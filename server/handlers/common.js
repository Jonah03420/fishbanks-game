// Lookups shared by the event handlers.
import { rooms } from '../rooms.js'
import { normalizeRoomCode } from '../validation.js'

// For events during a running game: the room and the human slot of `socket`,
// or null (no such room, no running game, not a player in it).
export function playerInGame(socket, roomCode) {
  const code = normalizeRoomCode(roomCode)
  const room = rooms.get(code)
  if (!room || room.phase !== 'game' || !room.gameState) return null
  const slot = room.slots.find(s => s.socketId === socket.id)
  if (!slot || slot.isAI) return null
  return { code, room, slot }
}
