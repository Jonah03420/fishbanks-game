// Game events: submit-decision, end-game (host only), dev-fast-forward (DEV_TOOLS=1 only).
import { kiDecisionEasy, kiDecisionHard } from '../../src/game/fishLogic.js'
import { aiRoundDecision } from '../../src/game/aiView.js'
import { DEV_TOOLS } from '../config.js'
import { rooms, humanSlots } from '../rooms.js'
import { normalizeRoomCode, sanitizeDecision } from '../validation.js'
import { safeOn } from '../safety.js'
import { emitToRoom } from '../io.js'
import { processRound, processRoundOrReport, endGameEarly } from '../round.js'
import { playerInGame } from './common.js'

export function registerGameHandlers(socket) {
  // ── submit-decision ──────────────────────────────────────────────────────────
  safeOn(socket, 'submit-decision', ({ roomCode, runde, decision }) => {
    const p = playerInGame(socket, roomCode)
    if (!p) return
    const { code, room, slot } = p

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

    room.pendingDecisions[slot.slotIndex] = sanitizeDecision(decision)

    const humans         = humanSlots(room)
    const submittedCount = humans.filter(s => room.pendingDecisions[s.slotIndex] !== undefined).length

    emitToRoom(code, 'decision-received', {
      slotIndex: slot.slotIndex,
      submitted: submittedCount,
      total: humans.length
    })

    console.log(`Decision from slot ${slot.slotIndex} in room ${code} (${submittedCount}/${humans.length})`)

    if (submittedCount === humans.length) {
      processRoundOrReport(room)
    }
  })

  // ── end-game (host only) ─────────────────────────────────────────────────────
  // Ends the game for everyone after the last completed round (endGameEarly).
  safeOn(socket, 'end-game', ({ roomCode }) => {
    const p = playerInGame(socket, roomCode)
    if (!p) return
    const { code, room } = p
    if (room.host !== socket.id) {
      socket.emit('error', { code: 'NOT_HOST', message: 'Only the host can end the game.' })
      return
    }
    console.log(`Host ends the game in room ${code} during round ${room.gameState.runde}`)
    endGameEarly(room)
  })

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
          // same information as the team itself (incl. probe ship)
          room.pendingDecisions[i] = aiRoundDecision(fn, gs, i, gs.params)
        })
        processRound(room)
      }
    })
  }
}
