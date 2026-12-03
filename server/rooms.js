// In-memory room store: creation, slots, client view of a room, cleanup.
// There is no database: a server restart ends every running game.
import { GAME_CONFIG } from '../src/game/fishLogic.js'
import { teamView, settingsView } from '../src/game/visibility.js'
import {
  AI_NAMES, SLOT_COLORS, CLEANUP_INTERVAL_MS, LOBBY_IDLE_MS, GAME_IDLE_MS, ENDED_KEEP_MS, MAX_IDLE_MS,
} from './config.js'

export const rooms = new Map()

export function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ' // excludes I and O
  let code
  do {
    code = Array.from({ length: 4 }, () =>
      chars[Math.floor(Math.random() * chars.length)]
    ).join('')
  } while (rooms.has(code))
  return code
}

export function createDefaultSettings(overrides = {}) {
  return {
    maxRounds: overrides.maxRounds ?? 20,
    numTeams: overrides.numTeams ?? 4,
    aiDifficulty: overrides.aiDifficulty ?? 'easy',
    // Information mode (src/game/visibility.js): 'full' or 'hidden'
    infoMode: overrides.infoMode ?? 'full',
    startingBalance: overrides.startingBalance ?? GAME_CONFIG.startGuthaben,
    startingFleet: overrides.startingFleet ?? GAME_CONFIG.initialBoote,
    fishPrice: overrides.fishPrice ?? GAME_CONFIG.fischPreis,
    newShipPrice: overrides.newShipPrice ?? GAME_CONFIG.bootKosten,
    auctionPrice: overrides.auctionPrice ?? GAME_CONFIG.auctionPreis,
    interestRate: overrides.interestRate ?? GAME_CONFIG.zinsRate,
    maxFishPopulation: overrides.maxFishPopulation ?? GAME_CONFIG.maxFischbestand,
    startingFish: overrides.startingFish ?? GAME_CONFIG.startFischbestand,
    reproductionRate: overrides.reproductionRate ?? GAME_CONFIG.wachstumsRate,
    operatingCosts: {
      harbor: GAME_CONFIG.harborCost,
      coastal: GAME_CONFIG.coastalCost,
      deepSea: GAME_CONFIG.deepSeaCost,
      ...overrides.operatingCosts
    }
  }
}

export function aiSlotName(slotIndex) {
  return AI_NAMES[slotIndex] || `AI Team ${slotIndex + 1}`
}

// An empty slot played by the AI
export function makeAISlot(slotIndex, aiDifficulty) {
  return {
    slotIndex,
    name: aiSlotName(slotIndex),
    socketId: null,
    isAI: true,
    aiDifficulty,
    color: SLOT_COLORS[slotIndex],
    isConnected: false,
    joinedAt: Date.now()
  }
}

export function buildSlots(numTeams, hostSocketId, hostName, aiDifficulty) {
  const slots = []
  // Slot 0: host (human)
  slots.push({
    slotIndex: 0,
    name: hostName,
    socketId: hostSocketId,
    isAI: false,
    aiDifficulty,
    color: SLOT_COLORS[0],
    isConnected: true,
    joinedAt: Date.now()
  })
  // Remaining slots: AI teams
  for (let i = 1; i < numTeams; i++) {
    slots.push(makeAISlot(i, aiDifficulty))
  }
  return slots
}

// Remove socketId and internal server fields before sending to clients
// (the host is exposed as hostSlotIndex instead of its socket id, so clients can
// follow a host handover). slotIndex: the team that receives it (a running
// game's state is that team's view, see src/game/visibility.js).
export function sanitizeRoom(room, slotIndex) {
  return {
    ...room,
    settings: settingsView(room.settings),
    gameState: room.gameState ? teamView(room.gameState, slotIndex) : room.gameState,
    pendingDecisions: undefined, // internal
    roundStart: undefined,       // internal (server/round.js)
    host: undefined,             // socket id, not sent
    hostSlotIndex: hostSlotIndexOf(room),
    slots: room.slots.map(slot => ({
      ...slot,
      socketId: undefined,
      sessionToken: undefined,
      disconnectedName: undefined,
    }))
  }
}

// Slot index of the current host, or null (no host, e.g. a paused game)
export function hostSlotIndexOf(room) {
  const host = room.host
  const hostSlot = host ? room.slots.find(s => s.socketId === host) : undefined
  return hostSlot ? hostSlot.slotIndex : null
}

export function hasHumanPlayers(room) {
  return room.slots.some(s => !s.isAI && s.socketId !== null)
}

// Connected human slots of a room
export function humanSlots(room) {
  return room.slots.filter(s => !s.isAI && s.socketId)
}

// Deletes idle rooms. Returns the deleted codes.
export function cleanupRooms(now = Date.now()) {
  const deleted = []
  rooms.forEach((room, code) => {
    const idle = now - room.lastActivity
    let shouldDelete = false

    if (room.phase === 'lobby' && !hasHumanPlayers(room) && idle > LOBBY_IDLE_MS) {
      shouldDelete = true
    } else if (room.phase === 'game' && !hasHumanPlayers(room) && idle > GAME_IDLE_MS) {
      shouldDelete = true // paused game nobody rejoined
    } else if (room.phase === 'ended') {
      // kept 30 min after the end, so a reload can show the results again
      shouldDelete = now - (room.endedAt ?? room.lastActivity) > ENDED_KEEP_MS
    } else if (idle > MAX_IDLE_MS) {
      shouldDelete = true
    }

    if (shouldDelete) {
      rooms.delete(code)
      deleted.push(code)
      console.log(`Room ${code} deleted by cleanup (phase: ${room.phase}, idle: ${Math.floor(idle / 60000)}m)`)
    }
  })
  return deleted
}

export function startCleanup() {
  return setInterval(() => cleanupRooms(), CLEANUP_INTERVAL_MS)
}
