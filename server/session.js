// Leaving, disconnecting and rejoining a room.
import { teamView } from '../src/game/visibility.js'
import { leaveAgreement } from '../src/game/agreement.js'
import { rooms, aiSlotName, humanSlots, hostSlotIndexOf } from './rooms.js'
import { getIo, emitRoomUpdated, emitListings, emitDecisionStatus, emitHostStatus, emitAgreements } from './io.js'
import { processRoundOrReport } from './round.js'
import { normalizeRoomCode } from './validation.js'

// Releases every slot `socket` holds in rooms other than `exceptCode`, via the
// normal voluntary-leave path (AI takeover / host handover as in handleLeave).
export function releaseOtherSlots(socket, exceptCode) {
  const codes = []
  rooms.forEach((room, code) => {
    if (code !== exceptCode && room.slots.some(s => s.socketId === socket.id)) codes.push(code)
  })
  for (const code of codes) handleLeave(socket, code, true)
}

// Gives a slot back to the reconnected player: the AI hands the team back,
// a decision already stored for the current round is kept.
export function rejoinSlot(socket, room, slot) {
  const code = room.code
  const team = room.gameState.teams[slot.slotIndex]

  // A stale socket of the same slot (connection not yet timed out) is detached
  // without running the leave logic.
  if (slot.socketId && slot.socketId !== socket.id) {
    const old = getIo().sockets.sockets.get(slot.socketId)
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
    gameState: teamView(room.gameState, slot.slotIndex),
    alreadySubmitted,
    serverNow: Date.now(),
    hostSlotIndex: hostSlotIndexOf(room),
  })
  if (!hostConnected) emitHostStatus(room)
  emitDecisionStatus(room, alreadySubmitted ? slot.slotIndex : null)
  emitListings(room)
  console.log(`${slot.name} rejoined room ${code} as slot ${slot.slotIndex}${alreadySubmitted ? ' (decision kept)' : ''}`)
}

// Reload / reconnect after the game has ended: the player gets the end state
// again (end dashboard). Nothing about the game changes; the room stays until
// the cleanup deletes it (ENDED_KEEP_MS after the end, server/rooms.js).
export function rejoinEnded(socket, room, slot) {
  const code = room.code
  if (slot.socketId && slot.socketId !== socket.id) {
    const old = getIo().sockets.sockets.get(slot.socketId)
    if (old) old.leave(code)
  }
  releaseOtherSlots(socket, code)
  slot.socketId = socket.id
  slot.isConnected = true
  socket.join(code)
  socket.emit('rejoined', {
    roomCode: code,
    slotIndex: slot.slotIndex,
    gameState: teamView(room.gameState, slot.slotIndex),
    alreadySubmitted: false,
    ended: true,
    serverNow: Date.now(),
    hostSlotIndex: hostSlotIndexOf(room),
  })
  console.log(`Slot ${slot.slotIndex} reopened the results of room ${code}`)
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

export function handleLeave(socket, roomCode, voluntary = false) {
  const code = normalizeRoomCode(roomCode)
  const room = rooms.get(code)
  if (!room) return

  const slot = room.slots.find(s => s.socketId === socket.id)
  if (!slot) return

  // Ended game: only detach the socket. The token survives a disconnect
  // (reload → rejoinEnded shows the results again); the room is kept for
  // ENDED_KEEP_MS whether or not anybody is connected.
  if (room.phase === 'ended') {
    slot.socketId = null
    slot.isConnected = false
    if (voluntary) slot.sessionToken = null
    if (room.host === socket.id) room.host = null
    socket.leave(code)
    return
  }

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
  slot.name = aiSlotName(slot.slotIndex)
  slot.socketId = null
  slot.isAI = true
  slot.isConnected = false
  if (voluntary || !inActiveGame) slot.sessionToken = null

  socket.leave(code)

  // Leaving for good ends the team's part in a fishing agreement (the AI is
  // never a party); a dropped connection does not (the player can rejoin)
  if (inActiveGame && voluntary) {
    const humans = humanSlots(room).map(s => s.slotIndex)
    if (leaveAgreement(room.gameState, slot.slotIndex, humans) && humans.length > 0) emitAgreements(room)
  }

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
      if (inActiveGame) emitHostStatus(room)
    } else {
      rooms.delete(code)
      return
    }
  }

  // If game in progress, check whether all remaining humans submitted
  if (inActiveGame && room.pendingDecisions) {
    const humans = humanSlots(room)
    if (humans.length === 0) {
      rooms.delete(code)
      return
    }
    // Tell the others: submitted counter and the team now shown as AI
    emitDecisionStatus(room)
    emitListings(room)
    const allSubmitted = humans.every(s => room.pendingDecisions[s.slotIndex] !== undefined)
    if (allSubmitted) {
      processRoundOrReport(room, ' (after leave)')
      return
    }
  }

  room.lastActivity = Date.now()
  emitRoomUpdated(room)
}
