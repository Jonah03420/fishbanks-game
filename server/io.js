// The Socket.io server instance and the emits that several modules share.
//
// Game data (game state, listings, teams) is never broadcast to the whole
// room: it is sent to each connected human team separately, after passing
// through teamView() (src/game/visibility.js). Events without game data
// (submitted counter, round errors) are broadcast.
import { teamView } from '../src/game/visibility.js'
import { sanitizeRoom, hostSlotIndexOf } from './rooms.js'

let io = null

export function setIo(instance) { io = instance }
export function getIo() { return io }

// Broadcast to every socket in the room (events WITHOUT game data only)
export function emitToRoom(code, event, payload) {
  io.to(code).emit(event, payload)
}

// Sends payloadFor(slotIndex) to the socket of every connected human team
export function emitToEachTeam(room, event, payloadFor) {
  for (const slot of room.slots) {
    if (slot.isAI || !slot.socketId) continue
    const socket = io.sockets.sockets.get(slot.socketId)
    if (socket) socket.emit(event, payloadFor(slot.slotIndex))
  }
}

// round-complete / game-ended: each team gets its view of the game state
export function emitGameState(room, event) {
  emitToEachTeam(room, event, slotIndex => ({ gameState: teamView(room.gameState, slotIndex) }))
}

// Live auction state (listings, teams, auction history), each team its own view.
// The history is included so a sale appears in it immediately, not only
// with the next round-complete.
export function emitListings(room) {
  emitToEachTeam(room, 'listings-updated', slotIndex => {
    const view = teamView(room.gameState, slotIndex)
    return {
      listings: view.auctionListings || [],
      teams: view.teams,
      auctionHistory: view.auctionHistory || [],
      serverNow: Date.now(),
    }
  })
}

// Fishing agreements (src/game/agreement.js), each team its own view
export function emitAgreements(room) {
  emitToEachTeam(room, 'agreement-updated', slotIndex => {
    const view = teamView(room.gameState, slotIndex)
    return { agreements: view.agreements || [], agreementRev: view.agreementRev || 0 }
  })
}

// Lobby / room info (contains the game state once a game is running)
export function emitRoomUpdated(room) {
  emitToEachTeam(room, 'room-updated', slotIndex => ({ room: sanitizeRoom(room, slotIndex) }))
}

// Broadcasts how many connected human teams have submitted this round.
export function emitDecisionStatus(room, slotIndex = null) {
  const humans         = room.slots.filter(s => !s.isAI && s.socketId)
  const submittedCount = humans.filter(s => room.pendingDecisions[s.slotIndex] !== undefined).length
  io.to(room.code).emit('decision-received', { slotIndex, submitted: submittedCount, total: humans.length })
  return { submittedCount, total: humans.length }
}

// Broadcasts which slot is host during a running game (the game screen shows
// the "End game" button only to the host). No game data.
export function emitHostStatus(room) {
  io.to(room.code).emit('host-changed', { hostSlotIndex: hostSlotIndexOf(room) })
}
