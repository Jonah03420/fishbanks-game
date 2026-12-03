// Autoritative, serverseitige Rundenverarbeitung — vgl. Abschnitt 4.3 der
// Arbeit. Die eigentlichen Regeln (feste Schrittfolge, siehe Kopfkommentar)
// liegen seiteneffektfrei in src/game/rules.js (processRoundState). Hier nur
// der Server-Rahmen: Auktions-Timer stoppen, KI-Angebote für die nächste
// Runde einstellen, nächste Runde bzw. Spielende senden.
import { processRoundState, advanceRound } from '../src/game/rules.js'
import { recordAgreementRound } from '../src/game/agreement.js'
import { clearListingTimer, clearAIEvalTimer, createAIListings, scheduleAIBidEvaluation } from './auction.js'
import { emitToRoom, emitGameState } from './io.js'

export function processRound(room) {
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
  // Fishing agreement: who kept the deep-sea limit this round (read only,
  // after the rules; never changes the round's result)
  recordAgreementRound(gs)
  // State after this completed round, before the next decision phase starts
  // (AI listings below already belong to it); see endGameEarly
  if (!isOver) snapshotRoundStart(room)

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
    room.endedAt = Date.now()
    emitGameState(room, 'game-ended')
    console.log(`Game ended in room ${room.code} (round ${gs.runde}, fish: ${gs.fischbestand})`)
  } else {
    emitGameState(room, 'round-complete')
    console.log(`Round ${gs.runde - 1} complete in room ${room.code}, fish: ${gs.fischbestand}`)
  }
}

// processRound for the last decision of a round; on an error the players are
// asked to resubmit. `context` is only for the log line.
export function processRoundOrReport(room, context = '') {
  try {
    processRound(room)
  } catch (err) {
    console.error(`processRound error in room ${room.code}${context}:`, err)
    // Reset pending decisions so players can retry
    room.pendingDecisions = {}
    emitToRoom(room.code, 'round-error', { message: 'Server error processing round. Please resubmit.' })
  }
}

// ─── Early end (host only) ────────────────────────────────────────────────────
// What the decision phase can change in the game state: fleets, balances and
// net worth (listings take ships off the seller, settled listings move money
// and ships) and the auction history. Kept on the room, never sent to clients.
export function snapshotRoundStart(room) {
  const gs = room.gameState
  room.roundStart = {
    teams: gs.teams.map(t => ({ fleet: t.fleet, bankBalance: t.bankBalance, netWorth: t.netWorth })),
    auctionHistoryLength: (gs.auctionHistory || []).length,
  }
}

// The host ends the game for everyone after the last COMPLETED round: the
// round in progress is discarded (submitted decisions dropped, open listings
// back to their sellers, sales made in this round undone) and everyone gets
// the end state. Who-controls-the-team flags (istKI etc.) are kept as they are.
export function endGameEarly(room) {
  const gs = room.gameState
  for (const listing of (gs.auctionListings || [])) {
    clearListingTimer(room.code, listing.id)
    clearAIEvalTimer(room.code, listing.id)
  }
  const snap = room.roundStart
  if (snap) {
    gs.teams.forEach((team, i) => {
      const t = snap.teams[i]
      if (!t) return
      team.fleet = t.fleet
      team.bankBalance = t.bankBalance
      team.netWorth = t.netWorth
    })
    if (gs.auctionHistory) gs.auctionHistory.length = snap.auctionHistoryLength
  }
  gs.auctionListings = []
  gs.listingEvents = []

  const completedRounds = gs.verlauf.length
  gs.runde = completedRounds // at the end, runde = last completed round (as after a full game)
  gs.endedEarly = { completedRounds, maxRounds: gs.maxRunden }
  gs.phase = 'ende'
  room.phase = 'ended'
  room.endedAt = Date.now()
  room.pendingDecisions = {}
  room.lastActivity = Date.now()
  emitGameState(room, 'game-ended')
  console.log(`Game ended early by the host in room ${room.code} after round ${completedRounds} of ${gs.maxRunden}`)
}
