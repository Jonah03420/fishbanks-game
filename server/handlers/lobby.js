// Lobby events: create / join / leave a room, settings, start, rejoin, disconnect.
import { randomUUID } from 'node:crypto'
import {
  rooms, generateRoomCode, createDefaultSettings, buildSlots, makeAISlot, sanitizeRoom,
} from '../rooms.js'
import {
  normalizeRoomCode, numberInRange, validatePlayerName, uniqueTeamName, validateRoomCode,
  validateSettings, NUMERIC_SETTINGS,
} from '../validation.js'
import { asObject, safeOn } from '../safety.js'
import { teamView, INFO_MODES } from '../../src/game/visibility.js'
import { getIo, emitRoomUpdated } from '../io.js'
import { initGameState } from '../gameState.js'
import { handleLeave, releaseOtherSlots, rejoinSlot } from '../session.js'

export function registerLobbyHandlers(socket) {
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
      room: sanitizeRoom(room, 0)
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
      room: sanitizeRoom(room, aiSlot.slotIndex)
    })

    emitRoomUpdated(room)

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
          room.slots.push(makeAISlot(i, prev.aiDifficulty))
        }
      } else if (newCount < oldCount) {
        // Only AI slots are removed here (see minTeams check above).
        room.slots = room.slots.slice(0, newCount)
        room.slots.forEach((s, i) => { s.slotIndex = i })
      }
    }
    if (['easy', 'hard'].includes(incoming.aiDifficulty)) prev.aiDifficulty = incoming.aiDifficulty
    if (INFO_MODES.includes(incoming.infoMode)) prev.infoMode = incoming.infoMode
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
    emitRoomUpdated(room)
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
        const s = getIo().sockets.sockets.get(slot.socketId)
        if (s) s.emit('game-started', { gameState: teamView(room.gameState, slot.slotIndex), slotIndex: slot.slotIndex })
      }
    }
    console.log(`Game started in room ${code} with ${room.slots.length} teams`)
  })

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

  // ── disconnect ──────────────────────────────────────────────────────────────
  safeOn(socket, 'disconnect', () => {
    console.log(`Socket ${socket.id} disconnected`)
    rooms.forEach(room => {
      const slot = room.slots.find(s => s.socketId === socket.id)
      if (slot) handleLeave(socket, room.code, false) // involuntary
    })
  })
}
