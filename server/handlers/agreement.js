// Fishing agreement events (src/game/agreement.js): propose-agreement,
// respond-agreement (accept / decline), withdraw-agreement.
// Only human teams of a running game in this room may take part; every
// request is checked by the pure functions, a refusal goes back to the
// sender as 'agreement-error' { code, message }. Nothing here touches the
// round rules: an agreement is shown and monitored, never enforced.
import { proposeAgreement, respondAgreement, withdrawAgreement, AGREEMENT_ERRORS } from '../../src/game/agreement.js'
import { safeOn } from '../safety.js'
import { emitAgreements } from '../io.js'
import { humanSlots } from '../rooms.js'
import { playerInGame } from './common.js'

function refuse(socket, code) {
  socket.emit('agreement-error', { code, message: AGREEMENT_ERRORS[code] ?? 'Not possible.' })
}

export function registerAgreementHandlers(socket) {
  // ── propose-agreement { roomCode, limit } ───────────────────────────────────
  safeOn(socket, 'propose-agreement', ({ roomCode, limit }) => {
    const p = playerInGame(socket, roomCode)
    if (!p) return
    const { code, room, slot } = p
    const humans = humanSlots(room).map(s => s.slotIndex)
    const res = proposeAgreement(room.gameState, slot.slotIndex, limit, humans)
    if (res.error) return refuse(socket, res.error)
    room.lastActivity = Date.now()
    emitAgreements(room)
    console.log(`Agreement ${res.agreement.id} proposed by slot ${slot.slotIndex} in room ${code}: max ${res.agreement.limit} deep sea`)
  })

  // ── respond-agreement { roomCode, agreementId, accept } ─────────────────────
  safeOn(socket, 'respond-agreement', ({ roomCode, agreementId, accept }) => {
    const p = playerInGame(socket, roomCode)
    if (!p) return
    const { code, room, slot } = p
    if (typeof agreementId !== 'string' || typeof accept !== 'boolean') return refuse(socket, 'BAD_REQUEST')
    const humans = humanSlots(room).map(s => s.slotIndex)
    const res = respondAgreement(room.gameState, slot.slotIndex, agreementId, accept, humans)
    if (res.error) return refuse(socket, res.error)
    room.lastActivity = Date.now()
    emitAgreements(room)
    console.log(`Agreement ${agreementId} ${accept ? 'accepted' : 'declined'} by slot ${slot.slotIndex} in room ${code} (${res.agreement.status})`)
  })

  // ── withdraw-agreement { roomCode, agreementId } ────────────────────────────
  safeOn(socket, 'withdraw-agreement', ({ roomCode, agreementId }) => {
    const p = playerInGame(socket, roomCode)
    if (!p) return
    const { code, room, slot } = p
    if (typeof agreementId !== 'string') return refuse(socket, 'BAD_REQUEST')
    const humans = humanSlots(room).map(s => s.slotIndex)
    const res = withdrawAgreement(room.gameState, slot.slotIndex, agreementId, humans)
    if (res.error) return refuse(socket, res.error)
    room.lastActivity = Date.now()
    emitAgreements(room)
    console.log(`Slot ${slot.slotIndex} withdrew from agreement ${agreementId} in room ${code} (${res.agreement.status})`)
  })
}
