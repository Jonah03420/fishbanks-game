// Non-binding fishing agreements between human teams (learning objective 3,
// Ostrom 1999; negotiation rounds and prisoner's dilemma, paper 3.2.3).
//
// An agreement is only PROPOSED, SHOWN and MONITORED, never enforced: the round
// rules (rules.js), the catch, the costs and the AI decisions don't read it.
// One kind of rule: "max N ships per team in the deep sea", valid until the
// end of the game. Pure functions on the game state (no I/O); the server
// (server/handlers/agreement.js) validates who may call them.
//
// gs.agreements: every agreement of the game, oldest first. At most one of
// them is open ('proposed' or 'active') at a time:
//   {
//     id, limit,                 // 'a1', max deep-sea ships per team (0..10)
//     proposerSlot, proposedRound,
//     status,                    // 'proposed' | 'active' | 'ended' | 'failed'
//     responses: { [slot]: { answer: 'accepted' | 'declined', runde } },
//     withdrawals: [{ slot, runde, reason: 'withdrew' | 'left' }],
//     activeFrom,                // first round it applies to (null while proposed)
//     endedRound,                // round in which it ended / failed (else null)
//     rounds: [{ runde, parties: [{ slot, deepSea, kept, byAI }] }],
//   }
// gs.agreementRev counts every change, so a client can tell a newer list
// from an older one (agreement-updated vs. a round result still on screen).

export const AGREEMENT_LIMIT_MIN = 0
export const AGREEMENT_LIMIT_MAX = 10

// Reasons a request is refused (the server sends them as agreement-error)
export const AGREEMENT_ERRORS = {
  LIMIT_RANGE: `The limit must be a whole number from ${AGREEMENT_LIMIT_MIN} to ${AGREEMENT_LIMIT_MAX}.`,
  ALREADY_OPEN: 'There already is an agreement in this room.',
  LAST_ROUND: 'No new agreement in the last round: it could not apply any more.',
  NEED_TWO_HUMANS: 'An agreement needs at least two human teams.',
  NOT_HUMAN: 'Only human teams can take part in an agreement.',
}

const OPEN = new Set(['proposed', 'active'])

export function agreementsOf(gs) {
  return Array.isArray(gs?.agreements) ? gs.agreements : []
}

// The open agreement of the room ('proposed' or 'active'), or null
export function currentAgreement(gs) {
  const list = agreementsOf(gs)
  for (let i = list.length - 1; i >= 0; i--) if (OPEN.has(list[i].status)) return list[i]
  return null
}

// The answer of team `slot` ('accepted' | 'declined' | undefined)
export const answerOf = (a, slot) => a?.responses?.[slot]?.answer

export const hasWithdrawn = (a, slot) => (a?.withdrawals || []).some(w => w.slot === slot)

// Teams that accepted and have not withdrawn (slot order)
export function partySlots(a) {
  if (!a) return []
  return Object.keys(a.responses || {}).map(Number)
    .filter(slot => answerOf(a, slot) === 'accepted' && !hasWithdrawn(a, slot))
    .sort((x, y) => x - y)
}

export const isParty = (a, slot) => partySlots(a).includes(slot)

function changed(gs) {
  gs.agreementRev = (gs.agreementRev || 0) + 1
}

// Team `slot` proposes "max `limit` ships per team in the deep sea".
// humanSlots: slots currently played by a human. The proposer accepts its
// own proposal. Returns { agreement } or { error } (a key of AGREEMENT_ERRORS).
export function proposeAgreement(gs, slot, limit, humanSlots) {
  if (!humanSlots.includes(slot)) return { error: 'NOT_HUMAN' }
  if (!Number.isInteger(limit) || limit < AGREEMENT_LIMIT_MIN || limit > AGREEMENT_LIMIT_MAX) return { error: 'LIMIT_RANGE' }
  if (currentAgreement(gs)) return { error: 'ALREADY_OPEN' }
  if (gs.runde >= gs.maxRunden) return { error: 'LAST_ROUND' }
  if (humanSlots.length < 2) return { error: 'NEED_TWO_HUMANS' }
  if (!Array.isArray(gs.agreements)) gs.agreements = []
  const agreement = {
    id: `a${gs.agreements.length + 1}`,
    limit,
    proposerSlot: slot,
    proposedRound: gs.runde,
    status: 'proposed',
    responses: { [slot]: { answer: 'accepted', runde: gs.runde } },
    withdrawals: [],
    activeFrom: null,
    endedRound: null,
    rounds: [],
  }
  gs.agreements.push(agreement)
  changed(gs)
  return { agreement }
}

// "max 2 ships per team in the deep sea"
export function ruleText(limit) {
  return `max ${limit} ${limit === 1 ? 'ship' : 'ships'} per team in the deep sea`
}
