import express from 'express'
import http from 'http'
import { Server } from 'socket.io'
import cors from 'cors'
import path from 'path'
import { fileURLToPath } from 'url'
import process from 'node:process'
import { randomUUID } from 'node:crypto'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
import {
  GAME_CONFIG,
  berechneNetWorth,
  kiDecisionEasy,
  kiDecisionHard,
  kiAuctionBidDecision,
  kiListingDecision,
} from './src/game/fishLogic.js'
import { processRoundState, advanceRound, settleListing } from './src/game/rules.js'

const PORT = process.env.PORT || 3002
// Developer tools (dev-fast-forward). Only with DEV_TOOLS=1 and never in
// production (Render sets NODE_ENV=production, see render.yaml).
const DEV_TOOLS = process.env.DEV_TOOLS === '1' && process.env.NODE_ENV !== 'production'
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173'

const app = express()
app.use(cors({ origin: CORS_ORIGIN }))
app.use(express.json())

const httpServer = http.createServer(app)
const io = new Server(httpServer, {
  cors: {
    origin: CORS_ORIGIN,
    methods: ['GET', 'POST']
  }
})

// ─── Room Management ──────────────────────────────────────────────────────────

const rooms = new Map()

// ─── Listing Timers ───────────────────────────────────────────────────────────

const listingTimers = new Map() // key: `${roomCode}:${listingId}` → timeoutId
const aiEvalTimers = new Map()  // key: `${roomCode}:${listingId}` → timeoutId (debounced AI bid reaction)

function clearListingTimer(roomCode, listingId) {
  const key = `${roomCode}:${listingId}`
  const id = listingTimers.get(key)
  if (id != null) { clearTimeout(id); listingTimers.delete(key) }
}

function clearAIEvalTimer(roomCode, listingId) {
  const key = `${roomCode}:${listingId}`
  const id = aiEvalTimers.get(key)
  if (id != null) { clearTimeout(id); aiEvalTimers.delete(key) }
}

// Auction countdown: restarts with every bid. The server is authoritative: it
// sends the absolute end time (listing.timerEndsAt) together with its own clock
// (serverNow) so clients can correct for a skewed local clock.
const AUCTION_TIMER_MS = 20000

function emitListings(room) {
  const gs = room.gameState
  io.to(room.code).emit('listings-updated', {
    listings: gs.auctionListings || [],
    teams: gs.teams,
    serverNow: Date.now(),
  })
}

// Applies a validated bid to a listing (used by both human place-bid and AI reactions).
function applyBid(room, roomCode, listing, slotIndex, bid) {
  const bidder = room.gameState.teams[slotIndex]
  if (!bidder) return

  listing.bids[slotIndex] = bid
  listing.topBid = bid
  listing.topBidderSlot = slotIndex
  listing.topBidderName = bidder.name
  // A team that bids is back in the auction (its earlier pass no longer counts)
  listing.passedBy = (listing.passedBy || []).filter(i => i !== slotIndex)

  clearListingTimer(roomCode, listing.id)
  listing.timerEndsAt = Date.now() + AUCTION_TIMER_MS
  listing.timerDurationMs = AUCTION_TIMER_MS
  const timerId = safeTimeout('resolve-listing', () => resolveListing(roomCode, listing.id), AUCTION_TIMER_MS)
  listingTimers.set(`${roomCode}:${listing.id}`, timerId)

  room.lastActivity = Date.now()
  emitListings(room)
}

// AI teams react to listing activity (new listings / human or AI bids) after a short,
// human-like delay. Debounced per listing so rapid-fire bids don't stack timers, and
// capped so AI can't keep an auction open forever — humans always get the final word.
const AI_BID_CAP_PER_LISTING = 3

function scheduleAIBidEvaluation(room, roomCode, listingId) {
  const key = `${roomCode}:${listingId}`
  clearAIEvalTimer(roomCode, listingId)
  const delay = 1800 + Math.random() * 3200 // 1.8–5s, feels like a real player reacting
  const timerId = safeTimeout('ai-bid-evaluation', () => {
    aiEvalTimers.delete(key)
    evaluateAIBids(room, roomCode, listingId)
  }, delay)
  aiEvalTimers.set(key, timerId)
}

function evaluateAIBids(room, roomCode, listingId) {
  if (room.phase !== 'game' || !room.gameState) return
  const gs = room.gameState
  const listing = (gs.auctionListings || []).find(l => l.id === listingId)
  if (!listing || listing.status !== 'open') return
  if ((listing.aiBidCount || 0) >= AI_BID_CAP_PER_LISTING) return

  let bestSlot = -1
  let bestBid = -1
  gs.teams.forEach((team, idx) => {
    if (idx === listing.sellerSlot || idx === listing.topBidderSlot || !team.istKI) return
    const bid = kiAuctionBidDecision(team, listing, gs, gs.params)
    if (bid != null && bid > bestBid) { bestBid = bid; bestSlot = idx }
  })

  if (bestSlot === -1) return
  listing.aiBidCount = (listing.aiBidCount || 0) + 1
  applyBid(room, roomCode, listing, bestSlot, bestBid)
  console.log(`AI bid on ${listingId} in room ${roomCode}: ${bestBid}€ by slot ${bestSlot}`)

  // Give other AI (or a human) a chance to react to this bid
  scheduleAIBidEvaluation(room, roomCode, listingId)
}

// AI teams list surplus ships on the marketplace when fish stock is thin —
// a slower, better-priced alternative to the instant distress sale.
function createAIListings(room) {
  const gs = room.gameState
  const newListings = []
  gs.teams.forEach((team, idx) => {
    if (!team.istKI) return
    const decision = kiListingDecision(team, gs, gs.params)
    if (!decision) return
    const count = Math.min(decision.ships, Math.max(0, team.fleet - 1))
    if (count <= 0) return

    team.fleet -= count
    team.netWorth = berechneNetWorth(team.bankBalance, team.fleet, gs.marketShipPrice)

    const listing = {
      id: `${room.code}-ai-${idx}-${gs.runde}-${Date.now()}`,
      sellerSlot: idx,
      sellerName: team.name,
      sellerFarbe: team.farbe,
      ships: count,
      askingPrice: decision.askingPrice,
      bids: {},
      topBid: null,
      topBidderSlot: null,
      topBidderName: null,
      status: 'open',
      timerEndsAt: null,
      passedBy: [],
      resolution: null,
      aiBidCount: 0,
    }
    gs.auctionListings.push(listing)
    newListings.push(listing)
  })
  return newListings
}

function resolveListing(roomCode, listingId) {
  const room = rooms.get(roomCode)
  if (!room?.gameState) return
  const gs = room.gameState
  const listing = (gs.auctionListings || []).find(l => l.id === listingId)
  if (!listing || listing.status !== 'open') return

  clearListingTimer(roomCode, listingId)
  clearAIEvalTimer(roomCode, listingId)
  settleListing(gs, listing)

  room.lastActivity = Date.now()
  emitListings(room)
  console.log(`Listing ${listingId} resolved in room ${roomCode}: ${listing.status}`)
}

const SLOT_COLORS = ['red', 'yellow', 'green', 'blue', 'purple', 'orange']

const SLOT_COLOR_EMOJI = {
  red: '🔴', yellow: '🟡', green: '🟢',
  blue: '🔵', purple: '🟣', orange: '🟠'
}

const AI_NAMES = [
  'Captain AI', 'Fleet Admiral', 'Sea Bot', 'Ocean AI',
  'Wave Runner', 'Deep Diver'
]

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ' // excludes I and O
  let code
  do {
    code = Array.from({ length: 4 }, () =>
      chars[Math.floor(Math.random() * chars.length)]
    ).join('')
  } while (rooms.has(code))
  return code
}

function createDefaultSettings(overrides = {}) {
  return {
    maxRounds: overrides.maxRounds ?? 20,
    numTeams: overrides.numTeams ?? 4,
    aiDifficulty: overrides.aiDifficulty ?? 'easy',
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

function buildSlots(numTeams, hostSocketId, hostName, aiDifficulty) {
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
    slots.push({
      slotIndex: i,
      name: AI_NAMES[i] || `AI Team ${i + 1}`,
      socketId: null,
      isAI: true,
      aiDifficulty,
      color: SLOT_COLORS[i],
      isConnected: false,
      joinedAt: Date.now()
    })
  }
  return slots
}

// Remove socketId and internal server fields before sending to clients
// (the host is exposed as hostSlotIndex instead of its socket id, so clients can
// follow a host handover).
function sanitizeRoom(room) {
  const host = room.host
  const hostSlot = host ? room.slots.find(s => s.socketId === host) : undefined
  return {
    ...room,
    pendingDecisions: undefined, // internal
    host: undefined,             // socket id, not sent
    hostSlotIndex: hostSlot ? hostSlot.slotIndex : null,
    slots: room.slots.map(slot => ({
      ...slot,
      socketId: undefined,
      sessionToken: undefined,
      disconnectedName: undefined,
    }))
  }
}

function hasHumanPlayers(room) {
  return room.slots.some(s => !s.isAI && s.socketId !== null)
}

// ─── HTTP Endpoints ───────────────────────────────────────────────────────────

app.get('/health', (_req, res) => {
  let connections = 0
  rooms.forEach(room => {
    room.slots.forEach(s => { if (!s.isAI && s.isConnected) connections++ })
  })
  res.json({
    status: 'ok',
    rooms: rooms.size,
    connections,
    uptime: Math.floor(process.uptime())
  })
})

app.get('/rooms', (_req, res) => {
  res.json({ count: rooms.size })
})

// ─── Socket Payload Guards ────────────────────────────────────────────────────
// Every socket handler runs through safeOn(): the payload is coerced to a plain
// object (null, primitives and arrays become {}), and any exception is logged
// instead of crashing the process. All rooms live in memory, so one uncaught
// throw would end every running session.

function asObject(payload) {
  return payload !== null && typeof payload === 'object' && !Array.isArray(payload) ? payload : {}
}

function safeOn(socket, event, handler) {
  socket.on(event, payload => {
    try {
      handler(asObject(payload))
    } catch (err) {
      console.error(`Error in '${event}' handler (socket ${socket.id}):`, err)
    }
  })
}

// Same guard for timer callbacks (listing countdowns, AI bid reactions).
function safeTimeout(label, fn, ms) {
  return setTimeout(() => {
    try { fn() } catch (err) { console.error(`Error in timer '${label}':`, err) }
  }, ms)
}

function normalizeRoomCode(roomCode) {
  return typeof roomCode === 'string' ? roomCode.toUpperCase() : ''
}

// Returns a finite number within [min, max] (integer if int=true), else undefined.
function numberInRange(value, min, max, int = false) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  if (int && !Number.isInteger(value)) return undefined
  if (value < min || value > max) return undefined
  return value
}

// ─── Validation Helpers ───────────────────────────────────────────────────────

function validatePlayerName(name) {
  return typeof name === 'string' && name.trim().length >= 1 && name.trim().length <= MAX_NAME_LENGTH
}

// Team names must be unique (case-insensitive) so players can tell the teams
// apart. Since step 3b-1 the history (verlauf) is keyed by slot index, not by
// name; the fixed keys and the '<name>_rs' rule below are kept anyway so the
// naming behaviour in the lobby stays unchanged.
const RESERVED_TEAM_NAMES = [
  'runde', 'fischbestand', 'gesamtFang', 'wetterfaktor', 'wachstum', 'marketShipPrice',
  '__proto__', 'constructor', 'prototype',
]
const MAX_NAME_LENGTH = 20

// Returns `desired` or, if taken (case-insensitive), "desired 2", "desired 3", …
function uniqueTeamName(desired, otherNames) {
  const taken = new Set()
  for (const n of [...otherNames, ...AI_NAMES, ...RESERVED_TEAM_NAMES]) {
    taken.add(n.toLowerCase())
    taken.add(`${n.toLowerCase()}_rs`)
  }
  const isFree = n => !taken.has(n.toLowerCase()) && !taken.has(`${n.toLowerCase()}_rs`)
  if (isFree(desired)) return desired
  for (let k = 2; ; k++) {
    const suffix = ` ${k}`
    const candidate = desired.slice(0, MAX_NAME_LENGTH - suffix.length).trimEnd() + suffix
    if (isFree(candidate)) return candidate
  }
}

function validateRoomCode(code) {
  return typeof code === 'string' && /^[A-Z]{4}$/.test(code)
}

function validateSettings(s) {
  if (!s || typeof s !== 'object') return {}
  const out = {}
  if ([10, 15, 20].includes(s.maxRounds)) out.maxRounds = s.maxRounds
  if (numberInRange(s.numTeams, 2, 6, true) !== undefined) out.numTeams = s.numTeams
  if (['easy', 'hard'].includes(s.aiDifficulty)) out.aiDifficulty = s.aiDifficulty
  return out
}

// ─── Game State Init ──────────────────────────────────────────────────────────

function initGameState(room) {
  const s = room.settings

  const params = {
    fishPrice: s.fishPrice,
    newShipPrice: s.newShipPrice,
    interestRate: s.interestRate,
    harborCost: s.operatingCosts.harbor,
    coastalCost: s.operatingCosts.coastal,
    deepSeaCost: s.operatingCosts.deepSea,
    maxFishPopulation: s.maxFishPopulation,
    startingFishStock: s.startingFish,
    fishReproductionRate: s.reproductionRate,
    // Informationsasymmetrie-Schalter: konzipiert, aber nicht an die UI
    // angebunden — vgl. Abschnitt 4.4 (Ausblick) der Arbeit. GamePage.jsx
    // wertet beide Flags bereits aus (Fischbestand/andere Fangergebnisse
    // ausblenden), sie sind hier aber fest auf "sichtbar" verdrahtet, da
    // validateSettings()/update-settings sie aktuell nicht entgegennimmt.
    showFishStock: true,
    showOtherCatches: true,
  }

  const teams = room.slots.map((slot, idx) => ({
    id: idx + 1,
    name: slot.name,
    farbe: SLOT_COLOR_EMOJI[slot.color] || '⚪',
    fleet: s.startingFleet,
    bankBalance: s.startingBalance,
    netWorth: s.startingBalance + s.startingFleet * s.auctionPrice,
    ausgesandteBoote: 0,
    harborShips: 0,
    coastalShips: 0,
    deepSeaShips: 0,
    letzterFang: 0,
    letzteZinsen: 0,
    shipsInDelivery: 0,
    auctionPurchases: 0,
    istKI: slot.isAI,
    aiDifficulty: slot.isAI ? s.aiDifficulty : null,
    isRealHuman: !slot.isAI,
    instantBuyCount: 0,
    instantSellCount: 0,
  }))

  return {
    runde: 1,
    fischbestand: Math.round(s.startingFish),   // display value (rounded)
    fischbestandExakt: s.startingFish,         // internal decimal stock
    phase: 'entscheidung',
    maxRunden: s.maxRounds,
    schwierigkeitsgrad: s.aiDifficulty,
    marketShipPrice: s.auctionPrice,
    auctionHistory: [],
    pendingAuctionOffers: [],
    auctionListings: [],
    listingEvents: [],
    teams,
    verlauf: [],
    params,
    ...(DEV_TOOLS ? { devTools: true } : {}), // client shows the dev button only then
  }
}

// ─── Round Processing ─────────────────────────────────────────────────────────
// Autoritative, serverseitige Rundenverarbeitung — vgl. Abschnitt 4.3 der
// Arbeit. Die eigentlichen Regeln (feste Schrittfolge, siehe Kopfkommentar)
// liegen seiteneffektfrei in src/game/rules.js (processRoundState). Hier nur
// der Server-Rahmen: Auktions-Timer stoppen, KI-Angebote für die nächste
// Runde einstellen, nächste Runde bzw. Spielende senden.

function processRound(room) {
  const gs = room.gameState
  if (!room.pendingDecisions) room.pendingDecisions = {}

  // Listings still open are settled inside processRoundState; stop their timers first
  for (const listing of (gs.auctionListings || [])) {
    if (listing.status === 'open') {
      clearListingTimer(room.code, listing.id)
      clearAIEvalTimer(room.code, listing.id)
    }
  }

  // Pure round rules (src/game/rules.js); AI decisions are added to pendingDecisions
  const { isOver } = processRoundState(gs, room.pendingDecisions)

  // AI teams put surplus ships up on the marketplace for the upcoming decision phase
  // (skip when the game just ended — there's no further phase to bid in)
  if (!isOver) {
    const newAIListings = createAIListings(room)
    for (const listing of newAIListings) {
      scheduleAIBidEvaluation(room, room.code, listing.id)
    }
  }

  room.pendingDecisions = {}
  room.lastActivity = Date.now()
  advanceRound(gs, isOver)

  if (isOver) {
    room.phase = 'ended'
    io.to(room.code).emit('game-ended', { gameState: gs })
    console.log(`Game ended in room ${room.code} (round ${gs.runde}, fish: ${gs.fischbestand})`)
  } else {
    io.to(room.code).emit('round-complete', { gameState: gs })
    console.log(`Round ${gs.runde - 1} complete in room ${room.code}, fish: ${gs.fischbestand}`)
  }
}

// ─── Socket Events ────────────────────────────────────────────────────────────

io.on('connection', socket => {
  // ── create-room ────────────────────────────────────────────────────────────
  safeOn(socket, 'create-room', ({ playerName, settings }) => {
    if (!validatePlayerName(playerName)) {
      socket.emit('error', { code: 'INVALID_NAME', message: 'Player name must be 1–20 characters.' })
      return
    }

    // One socket = one slot: leave any room this socket is still in
    // (e.g. an ended game the client navigated away from).
    releaseOtherSlots(socket, null)

    const validatedSettings = validateSettings(asObject(settings))
    const mergedSettings = createDefaultSettings(validatedSettings)

    const roomCode = generateRoomCode()
    const now = Date.now()

    const room = {
      code: roomCode,
      host: socket.id,
      phase: 'lobby',
      createdAt: now,
      lastActivity: now,
      settings: mergedSettings,
      slots: buildSlots(
        mergedSettings.numTeams,
        socket.id,
        uniqueTeamName(playerName.trim(), []),
        mergedSettings.aiDifficulty
      ),
      gameState: null,
      pendingDecisions: {},
    }

    room.slots[0].sessionToken = randomUUID()
    rooms.set(roomCode, room)
    socket.join(roomCode)

    socket.emit('room-created', {
      roomCode,
      slotIndex: 0,
      sessionToken: room.slots[0].sessionToken,
      room: sanitizeRoom(room)
    })

    console.log(`Room ${roomCode} created by ${room.slots[0].name}`)
  })

  // ── join-room ───────────────────────────────────────────────────────────────
  safeOn(socket, 'join-room', ({ playerName, roomCode }) => {
    if (!validatePlayerName(playerName)) {
      socket.emit('error', { code: 'INVALID_NAME', message: 'Player name must be 1–20 characters.' })
      return
    }

    const code = normalizeRoomCode(roomCode)
    if (!validateRoomCode(code)) {
      socket.emit('error', { code: 'ROOM_NOT_FOUND', message: 'Room not found.' })
      return
    }

    const room = rooms.get(code)
    if (!room) {
      socket.emit('error', { code: 'ROOM_NOT_FOUND', message: 'Room not found.' })
      return
    }

    if (room.slots.some(s => s.socketId === socket.id)) {
      socket.emit('error', { code: 'ALREADY_IN_ROOM', message: 'You are already in this room.' })
      return
    }

    if (room.phase !== 'lobby') {
      socket.emit('error', { code: 'GAME_IN_PROGRESS', message: 'Game already started.' })
      return
    }

    const aiSlot = room.slots.find(s => s.isAI)
    if (!aiSlot) {
      socket.emit('error', { code: 'ROOM_FULL', message: 'No open slots.' })
      return
    }

    // Join will succeed: release a slot this socket still holds in another room.
    releaseOtherSlots(socket, code)

    aiSlot.name = uniqueTeamName(
      playerName.trim(),
      room.slots.filter(s => s !== aiSlot).map(s => s.name)
    )
    aiSlot.socketId = socket.id
    aiSlot.isAI = false
    aiSlot.isConnected = true
    aiSlot.joinedAt = Date.now()
    aiSlot.sessionToken = randomUUID()
    room.lastActivity = Date.now()

    socket.join(code)

    socket.emit('room-joined', {
      slotIndex: aiSlot.slotIndex,
      sessionToken: aiSlot.sessionToken,
      room: sanitizeRoom(room)
    })

    io.to(code).emit('room-updated', { room: sanitizeRoom(room) })

    console.log(`${aiSlot.name} joined room ${code} as slot ${aiSlot.slotIndex}`)
  })

  // ── leave-room ──────────────────────────────────────────────────────────────
  safeOn(socket, 'leave-room', ({ roomCode }) => {
    handleLeave(socket, roomCode, true) // voluntary
  })

  // ── update-settings ─────────────────────────────────────────────────────────
  safeOn(socket, 'update-settings', ({ roomCode, settings }) => {
    const code = normalizeRoomCode(roomCode)
    const room = rooms.get(code)
    if (!room) return

    if (room.host !== socket.id) {
      socket.emit('error', { code: 'NOT_HOST', message: 'Only the host can change settings.' })
      return
    }
    if (room.phase !== 'lobby') {
      socket.emit('error', { code: 'GAME_IN_PROGRESS', message: 'Settings cannot be changed once the game has started.' })
      return
    }

    const prev = room.settings
    const incoming = asObject(settings)

    if ([10, 15, 20].includes(incoming.maxRounds)) prev.maxRounds = incoming.maxRounds
    // Team count 2–6. Slots held by human players (incl. the host) can't be
    // removed: the count can only go down to the highest occupied slot + 1.
    const minTeams = Math.max(2, ...room.slots.filter(s => !s.isAI).map(s => s.slotIndex + 1))
    if (numberInRange(incoming.numTeams, 2, 6, true) !== undefined && incoming.numTeams < minTeams) {
      socket.emit('error', { code: 'SLOTS_OCCUPIED', message: `At least ${minTeams} teams: those slots are taken by players.` })
    } else if (numberInRange(incoming.numTeams, 2, 6, true) !== undefined) {
      const oldCount = prev.numTeams
      const newCount = incoming.numTeams
      prev.numTeams = newCount

      if (newCount > oldCount) {
        for (let i = oldCount; i < newCount; i++) {
          room.slots.push({
            slotIndex: i,
            name: AI_NAMES[i] || `AI Team ${i + 1}`,
            socketId: null,
            isAI: true,
            aiDifficulty: prev.aiDifficulty,
            color: SLOT_COLORS[i],
            isConnected: false,
            joinedAt: Date.now()
          })
        }
      } else if (newCount < oldCount) {
        // Only AI slots are removed here (see minTeams check above).
        room.slots = room.slots.slice(0, newCount)
        room.slots.forEach((s, i) => { s.slotIndex = i })
      }
    }
    if (['easy', 'hard'].includes(incoming.aiDifficulty)) prev.aiDifficulty = incoming.aiDifficulty
    // Numeric parameters: finite numbers in a sane range only (defaults unchanged).
    const NUMERIC_SETTINGS = {
      startingBalance:   [0, 1e7, false],
      startingFleet:     [0, 100, true],
      fishPrice:         [0, 1e6, false],
      newShipPrice:      [0, 1e6, false],
      auctionPrice:      [0, 1e6, false],
      interestRate:      [0, 1, false],
      maxFishPopulation: [1, 1e7, false],
      startingFish:      [0, 1e7, false],
      reproductionRate:  [0, 10, false],
    }
    for (const [key, [min, max, int]] of Object.entries(NUMERIC_SETTINGS)) {
      const v = numberInRange(incoming[key], min, max, int)
      if (v !== undefined) prev[key] = v
    }
    const costs = asObject(incoming.operatingCosts)
    for (const key of ['harbor', 'coastal', 'deepSea']) {
      const v = numberInRange(costs[key], 0, 1e6)
      if (v !== undefined) prev.operatingCosts[key] = v
    }

    room.lastActivity = Date.now()
    io.to(code).emit('room-updated', { room: sanitizeRoom(room) })
  })

  // ── start-game ───────────────────────────────────────────────────────────────
  safeOn(socket, 'start-game', ({ roomCode }) => {
    const code = normalizeRoomCode(roomCode)
    const room = rooms.get(code)
    if (!room) return

    if (room.host !== socket.id) {
      socket.emit('error', { code: 'NOT_HOST', message: 'Only the host can start the game.' })
      return
    }
    if (room.phase !== 'lobby') {
      socket.emit('error', { code: 'ALREADY_STARTED', message: 'Game already started.' })
      return
    }

    room.gameState = initGameState(room)
    room.phase = 'game'
    room.pendingDecisions = {}
    room.lastActivity = Date.now()

    // Send each connected human their own slotIndex so the client never relies
    // on a potentially-stale closure value.
    for (const slot of room.slots) {
      if (!slot.isAI && slot.socketId) {
        const s = io.sockets.sockets.get(slot.socketId)
        if (s) s.emit('game-started', { gameState: room.gameState, slotIndex: slot.slotIndex })
      }
    }
    console.log(`Game started in room ${code} with ${room.slots.length} teams`)
  })

  // ── submit-decision ──────────────────────────────────────────────────────────
  safeOn(socket, 'submit-decision', ({ roomCode, runde, decision }) => {
    const code = normalizeRoomCode(roomCode)
    const room = rooms.get(code)
    if (!room || room.phase !== 'game' || !room.gameState) return

    const slot = room.slots.find(s => s.socketId === socket.id)
    if (!slot || slot.isAI) return

    // Idempotent per round: a decision tagged with another round (e.g. a
    // double-click that arrives after the round was already processed) and a
    // second decision from the same slot in the same round are ignored.
    // `runde` is optional for older clients; the current client always sends it.
    if (runde !== undefined && runde !== room.gameState.runde) {
      console.log(`Ignored decision from slot ${slot.slotIndex} in room ${code}: round ${runde} ≠ current ${room.gameState.runde}`)
      return
    }
    if (room.pendingDecisions[slot.slotIndex] !== undefined) {
      console.log(`Ignored duplicate decision from slot ${slot.slotIndex} in room ${code} (round ${room.gameState.runde})`)
      return
    }

    // Sanitize and store decision
    const dec = {
      harborShips:   Math.max(0, parseInt(decision?.harborShips)   || 0),
      coastalShips:  Math.max(0, parseInt(decision?.coastalShips)  || 0),
      deepSeaShips:  Math.max(0, parseInt(decision?.deepSeaShips)  || 0),
      shipsToBuy:    Math.max(0, parseInt(decision?.shipsToBuy)    || 0),
      shipsToSell:   Math.max(0, parseInt(decision?.shipsToSell)   || 0),
      newShipOrders: Math.max(0, parseInt(decision?.newShipOrders) || 0),
    }
    room.pendingDecisions[slot.slotIndex] = dec

    const humanSlots     = room.slots.filter(s => !s.isAI && s.socketId)
    const submittedCount = humanSlots.filter(s => room.pendingDecisions[s.slotIndex] !== undefined).length

    io.to(code).emit('decision-received', {
      slotIndex: slot.slotIndex,
      submitted: submittedCount,
      total: humanSlots.length
    })

    console.log(`Decision from slot ${slot.slotIndex} in room ${code} (${submittedCount}/${humanSlots.length})`)

    if (submittedCount === humanSlots.length) {
      try {
        processRound(room)
      } catch (err) {
        console.error(`processRound error in room ${code}:`, err)
        // Reset pending decisions so players can retry
        room.pendingDecisions = {}
        io.to(code).emit('round-error', { message: 'Server error processing round. Please resubmit.' })
      }
    }
  })

  // ── create-listing ──────────────────────────────────────────────────────────
  safeOn(socket, 'create-listing', ({ roomCode, ships, askingPrice }) => {
    const code = normalizeRoomCode(roomCode)
    const room = rooms.get(code)
    if (!room || room.phase !== 'game' || !room.gameState) return
    const slot = room.slots.find(s => s.socketId === socket.id)
    if (!slot || slot.isAI) return

    const team = room.gameState.teams[slot.slotIndex]
    if (!team) return
    const count = parseInt(ships)
    if (!Number.isInteger(count) || count < 1) return // 0 / invalid ships: rejected (was silently 1)
    const price = Math.max(1, parseInt(askingPrice) || 1)
    if (team.fleet - count < 1) return // must keep ≥1 ship

    team.fleet -= count
    team.netWorth = berechneNetWorth(team.bankBalance, team.fleet, room.gameState.marketShipPrice)

    const listing = {
      id: `${code}-${slot.slotIndex}-${Date.now()}`,
      sellerSlot: slot.slotIndex,
      sellerName: team.name,
      sellerFarbe: team.farbe,
      ships: count,
      askingPrice: price,
      bids: {},
      topBid: null,
      topBidderSlot: null,
      topBidderName: null,
      status: 'open',
      timerEndsAt: null,
      passedBy: [],
      resolution: null,
      aiBidCount: 0,
    }
    if (!room.gameState.auctionListings) room.gameState.auctionListings = []
    room.gameState.auctionListings.push(listing)
    room.lastActivity = Date.now()

    emitListings(room)
    console.log(`Listing ${listing.id} created in room ${code}`)
    scheduleAIBidEvaluation(room, code, listing.id)
  })

  // ── place-bid ───────────────────────────────────────────────────────────────
  safeOn(socket, 'place-bid', ({ roomCode, listingId, amount }) => {
    const code = normalizeRoomCode(roomCode)
    const room = rooms.get(code)
    if (!room || room.phase !== 'game' || !room.gameState) return
    const slot = room.slots.find(s => s.socketId === socket.id)
    if (!slot || slot.isAI) return

    const listing = (room.gameState.auctionListings || []).find(l => l.id === listingId)
    if (!listing || listing.status !== 'open' || listing.sellerSlot === slot.slotIndex) return

    const bid = parseInt(amount) || 0
    if (bid < listing.askingPrice) return
    if (listing.topBid != null && bid <= listing.topBid) return

    const bidder = room.gameState.teams[slot.slotIndex]
    if (!bidder || bidder.bankBalance < bid) return

    applyBid(room, code, listing, slot.slotIndex, bid)
    console.log(`Bid on ${listingId} in room ${code}: ${bid}€ by slot ${slot.slotIndex}`)
    scheduleAIBidEvaluation(room, code, listingId)
  })

  // ── cancel-listing ───────────────────────────────────────────────────────────
  safeOn(socket, 'cancel-listing', ({ roomCode, listingId }) => {
    const code = normalizeRoomCode(roomCode)
    const room = rooms.get(code)
    if (!room || room.phase !== 'game' || !room.gameState) return
    const slot = room.slots.find(s => s.socketId === socket.id)
    if (!slot || slot.isAI) return

    const listings = room.gameState.auctionListings || []
    const listing = listings.find(l => l.id === listingId)
    if (!listing || listing.status !== 'open' || listing.sellerSlot !== slot.slotIndex) return
    if (listing.topBid != null) return // bids placed — cannot cancel

    clearListingTimer(code, listingId)
    clearAIEvalTimer(code, listingId)
    const seller = room.gameState.teams[slot.slotIndex]
    if (seller) {
      seller.fleet += listing.ships
      seller.netWorth = berechneNetWorth(seller.bankBalance, seller.fleet, room.gameState.marketShipPrice)
    }
    room.gameState.auctionListings = listings.filter(l => l.id !== listingId)
    room.lastActivity = Date.now()

    emitListings(room)
    console.log(`Listing ${listingId} cancelled in room ${code}`)
  })

  // ── pass-listing ─────────────────────────────────────────────────────────────
  safeOn(socket, 'pass-listing', ({ roomCode, listingId }) => {
    const code = normalizeRoomCode(roomCode)
    const room = rooms.get(code)
    if (!room || room.phase !== 'game' || !room.gameState) return
    const slot = room.slots.find(s => s.socketId === socket.id)
    if (!slot || slot.isAI) return

    const listing = (room.gameState.auctionListings || []).find(l => l.id === listingId)
    if (!listing || listing.status !== 'open' || listing.sellerSlot === slot.slotIndex) return
    // The current top bidder can't pass (it would end the auction in its own favour)
    if (listing.topBidderSlot === slot.slotIndex) {
      socket.emit('error', { code: 'TOP_BIDDER_CANNOT_PASS', message: 'You are the top bidder and cannot pass.' })
      return
    }

    if (!listing.passedBy.includes(slot.slotIndex)) listing.passedBy.push(slot.slotIndex)

    // End early only when every other eligible team has passed. Eligible =
    // connected human teams except the seller and the current top bidder
    // (AI teams don't pass; they bid on their own short reaction timer).
    const eligible = room.slots.filter(s =>
      !s.isAI && s.socketId && s.slotIndex !== listing.sellerSlot && s.slotIndex !== listing.topBidderSlot
    )
    if (eligible.length > 0 && eligible.every(s => listing.passedBy.includes(s.slotIndex))) {
      resolveListing(code, listingId)
      return
    }

    room.lastActivity = Date.now()
    emitListings(room)
  })

  // ── disconnect ──────────────────────────────────────────────────────────────
  // ── dev-fast-forward (DEV_TOOLS=1 only) ─────────────────────────────────────
  // The AI plays all remaining rounds for EVERY team (humans included, with the
  // room's AI difficulty), e.g. to produce dashboard screenshots quickly.
  if (DEV_TOOLS) {
    safeOn(socket, 'dev-fast-forward', ({ roomCode }) => {
      const code = normalizeRoomCode(roomCode)
      const room = rooms.get(code)
      if (!room || room.phase !== 'game' || !room.gameState) return
      if (room.host !== socket.id) {
        socket.emit('error', { code: 'NOT_HOST', message: 'Only the host can fast-forward.' })
        return
      }
      console.log(`[dev] fast-forward in room ${code} from round ${room.gameState.runde}`)
      for (let guard = 0; room.phase === 'game' && guard <= room.gameState.maxRunden; guard++) {
        const gs = room.gameState
        gs.teams.forEach((team, i) => {
          if (team.istKI) return // AI teams decide inside processRound
          const fn = room.settings.aiDifficulty === 'hard' ? kiDecisionHard : kiDecisionEasy
          room.pendingDecisions[i] = fn(team, gs, gs.params)
        })
        processRound(room)
      }
    })
  }

  // ── rejoin-room ─────────────────────────────────────────────────────────────
  // A player whose connection dropped during a running game gets their team
  // back from the AI. The client sends the session token(s) it stored at
  // create/join. takeover=true is only sent for the token of the same browser
  // tab (sessionStorage): then a still-registered, stale socket of that slot is
  // replaced. Tokens from other tabs (localStorage) only work for a slot whose
  // player is currently disconnected, so a second tab can't steal a live team.
  safeOn(socket, 'rejoin-room', ({ sessions }) => {
    const list = Array.isArray(sessions) ? sessions.slice(0, 5) : []
    for (const entry of list) {
      const { roomCode, token, takeover } = asObject(entry)
      if (typeof token !== 'string' || token.length < 10) continue
      const code = normalizeRoomCode(roomCode)
      const room = rooms.get(code)
      if (!room || room.phase !== 'game' || !room.gameState) continue
      const slot = room.slots.find(s => s.sessionToken === token)
      if (!slot) continue
      if (slot.socketId && slot.socketId !== socket.id && takeover !== true) continue

      rejoinSlot(socket, room, slot)
      return
    }
    socket.emit('rejoin-failed', { reason: 'NO_ACTIVE_SESSION' })
  })

  safeOn(socket, 'disconnect', () => {
    console.log(`Socket ${socket.id} disconnected`)
    rooms.forEach(room => {
      const slot = room.slots.find(s => s.socketId === socket.id)
      if (slot) handleLeave(socket, room.code, false) // involuntary
    })
  })
})

// Releases every slot `socket` holds in rooms other than `exceptCode`, via the
// normal voluntary-leave path (AI takeover / host handover as in handleLeave).
function releaseOtherSlots(socket, exceptCode) {
  const codes = []
  rooms.forEach((room, code) => {
    if (code !== exceptCode && room.slots.some(s => s.socketId === socket.id)) codes.push(code)
  })
  for (const code of codes) handleLeave(socket, code, true)
}

// Broadcasts how many connected human teams have submitted this round.
function emitDecisionStatus(room, slotIndex = null) {
  const humanSlots     = room.slots.filter(s => !s.isAI && s.socketId)
  const submittedCount = humanSlots.filter(s => room.pendingDecisions[s.slotIndex] !== undefined).length
  io.to(room.code).emit('decision-received', { slotIndex, submitted: submittedCount, total: humanSlots.length })
  return { submittedCount, total: humanSlots.length }
}

// Gives a slot back to the reconnected player: the AI hands the team back,
// a decision already stored for the current round is kept.
function rejoinSlot(socket, room, slot) {
  const code = room.code
  const team = room.gameState.teams[slot.slotIndex]

  // A stale socket of the same slot (connection not yet timed out) is detached
  // without running the leave logic.
  if (slot.socketId && slot.socketId !== socket.id) {
    const old = io.sockets.sockets.get(slot.socketId)
    if (old) {
      old.leave(code)
      old.emit('kicked', { reason: 'This team was opened in another window.' })
    }
  }
  releaseOtherSlots(socket, code)

  slot.socketId    = socket.id
  slot.isAI        = false
  slot.isConnected = true
  if (team) {
    slot.name = team.name
    team.istKI = false
    team.disconnectedHuman = false
  }
  // No connected host (room was paused, or host is gone): the rejoining player takes over
  const hostConnected = room.slots.some(s => !s.isAI && s.socketId && s.socketId === room.host)
  if (!hostConnected) room.host = socket.id
  room.lastActivity = Date.now()
  socket.join(code)

  const alreadySubmitted = room.pendingDecisions[slot.slotIndex] !== undefined
  socket.emit('rejoined', {
    roomCode: code,
    slotIndex: slot.slotIndex,
    gameState: room.gameState,
    alreadySubmitted,
    serverNow: Date.now(),
  })
  emitDecisionStatus(room, alreadySubmitted ? slot.slotIndex : null)
  emitListings(room)
  console.log(`${slot.name} rejoined room ${code} as slot ${slot.slotIndex}${alreadySubmitted ? ' (decision kept)' : ''}`)
}

// ─── Leave Helper ─────────────────────────────────────────────────────────────
// Host-Übergabe und KI-Übernahme bei Verbindungsabbruch — vgl. Abschnitt 4.2
// der Arbeit. Verlässt ein Team die Partie (freiwillig oder durch
// Verbindungsabbruch), übernimmt eine KI (mit der Raum-Standardschwierigkeit)
// nahtlos den Slot, damit das Spiel für die übrigen Teams weiterläuft. War
// das ausgeschiedene Team der Host, wird die Host-Rolle automatisch an das
// nächste verbleibende menschliche Team übergeben; sind keine menschlichen
// Teams mehr im Raum, wird der Raum gelöscht.
// voluntary=true  → player clicked "Leave"
// voluntary=false → socket dropped (team gets disconnectedHuman flag for UI)

function handleLeave(socket, roomCode, voluntary = false) {
  const code = normalizeRoomCode(roomCode)
  const room = rooms.get(code)
  if (!room) return

  const slot = room.slots.find(s => s.socketId === socket.id)
  if (!slot) return

  const inActiveGame = room.phase === 'game' && room.gameState

  // Hand the team to AI; flag unexpected disconnects for the UI
  if (inActiveGame) {
    const team = room.gameState.teams[slot.slotIndex]
    if (team) {
      team.istKI = true
      team.aiDifficulty = room.settings.aiDifficulty
      team.disconnectedHuman = !voluntary
    }
  }

  // Always replace slot with AI placeholder. The session token survives an
  // involuntary disconnect during a game, so the player can rejoin (see
  // rejoin-room); leaving voluntarily or in the lobby ends the session.
  slot.name = AI_NAMES[slot.slotIndex] || `AI Team ${slot.slotIndex + 1}`
  slot.socketId = null
  slot.isAI = true
  slot.isConnected = false
  if (voluntary || !inActiveGame) slot.sessionToken = null

  socket.leave(code)

  const humansLeft = room.slots.some(s => !s.isAI && s.socketId)
  // Last human dropped out of a running game involuntarily: keep the room
  // paused (no host, no round processing) so they can rejoin. The cleanup
  // interval deletes it if nobody comes back.
  if (!humansLeft && inActiveGame && !voluntary) {
    room.host = null
    room.lastActivity = Date.now()
    console.log(`Room ${code} paused: no connected players (waiting for rejoin)`)
    return
  }

  // Reassign host if needed
  if (room.host === socket.id) {
    const nextHuman = room.slots.find(s => !s.isAI && s.socketId)
    if (nextHuman) {
      room.host = nextHuman.socketId
    } else {
      rooms.delete(code)
      return
    }
  }

  // If game in progress, check whether all remaining humans submitted
  if (inActiveGame && room.pendingDecisions) {
    const humanSlots = room.slots.filter(s => !s.isAI && s.socketId)
    if (humanSlots.length === 0) {
      rooms.delete(code)
      return
    }
    // Tell the others: submitted counter and the team now shown as AI
    emitDecisionStatus(room)
    emitListings(room)
    const allSubmitted = humanSlots.every(s => room.pendingDecisions[s.slotIndex] !== undefined)
    if (allSubmitted) {
      try {
        processRound(room)
      } catch (err) {
        console.error(`processRound error in room ${code} (after leave):`, err)
        room.pendingDecisions = {}
        io.to(code).emit('round-error', { message: 'Server error processing round. Please resubmit.' })
      }
      return
    }
  }

  room.lastActivity = Date.now()
  io.to(code).emit('room-updated', { room: sanitizeRoom(room) })
}

// ─── Cleanup Interval ─────────────────────────────────────────────────────────

setInterval(() => {
  const now = Date.now()
  const TEN_MIN    = 10 * 60 * 1000
  const FIFTEEN_MIN = 15 * 60 * 1000
  const SIXTY_MIN  = 60 * 60 * 1000

  rooms.forEach((room, code) => {
    const idle = now - room.lastActivity
    let shouldDelete = false

    if (room.phase === 'lobby' && !hasHumanPlayers(room) && idle > TEN_MIN) {
      shouldDelete = true
    } else if (room.phase === 'game' && !hasHumanPlayers(room) && idle > FIFTEEN_MIN) {
      shouldDelete = true // paused game nobody rejoined
    } else if (room.phase === 'ended' && idle > FIFTEEN_MIN) {
      shouldDelete = true
    } else if (idle > SIXTY_MIN) {
      shouldDelete = true
    }

    if (shouldDelete) {
      rooms.delete(code)
      console.log(`Room ${code} deleted by cleanup (phase: ${room.phase}, idle: ${Math.floor(idle / 60000)}m)`)
    }
  })
}, 5 * 60 * 1000)

// ─── Static Frontend (Production) ────────────────────────────────────────────

if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, 'dist')))
  app.get(/.*/, (_req, res) => {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'))
  })
}

// ─── Start ────────────────────────────────────────────────────────────────────

// Last resort: log instead of exiting. Room state is in memory only, so a crash
// would end every running session. Handlers are already guarded by safeOn().
process.on('uncaughtException', err => console.error('Uncaught exception:', err))
process.on('unhandledRejection', err => console.error('Unhandled rejection:', err))

httpServer.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error('Port already in use, try: $env:PORT=3003; node server.js')
    process.exit(1)
  }
})

httpServer.listen(PORT, () => {
  console.log(`Fish Banks Server running on port ${PORT}`)
  console.log('Cleanup interval started')
})
