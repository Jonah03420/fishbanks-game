// The Socket.io server instance and the emits that several modules share.
let io = null

export function setIo(instance) { io = instance }
export function getIo() { return io }

// Broadcast to every socket in the room
export function emitToRoom(code, event, payload) {
  io.to(code).emit(event, payload)
}

// Live auction state (listings + teams) for everyone in the room
export function emitListings(room) {
  const gs = room.gameState
  io.to(room.code).emit('listings-updated', {
    listings: gs.auctionListings || [],
    teams: gs.teams,
    serverNow: Date.now(),
  })
}

// Broadcasts how many connected human teams have submitted this round.
export function emitDecisionStatus(room, slotIndex = null) {
  const humans         = room.slots.filter(s => !s.isAI && s.socketId)
  const submittedCount = humans.filter(s => room.pendingDecisions[s.slotIndex] !== undefined).length
  io.to(room.code).emit('decision-received', { slotIndex, submitted: submittedCount, total: humans.length })
  return { submittedCount, total: humans.length }
}
