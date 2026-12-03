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
  NO_AGREEMENT: 'This agreement is no longer open.',
  ALREADY_RESPONDED: 'Your team has already answered this proposal.',
  NOT_A_PARTY: 'Your team is not a party to this agreement.',
  BAD_REQUEST: 'Invalid agreement request.',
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

// The open agreement with this id, or null
function openAgreement(gs, id) {
  const a = currentAgreement(gs)
  return a && a.id === id ? a : null
}

// After every answer / withdrawal: a proposal without parties, or one that
// every human team has answered with fewer than two parties, has failed; an
// active agreement with fewer than two parties has ended.
function settle(a, humanSlots, runde) {
  const parties = partySlots(a).length
  if (a.status === 'proposed') {
    const everyoneAnswered = humanSlots.every(slot => answerOf(a, slot) !== undefined)
    if (parties === 0 || (everyoneAnswered && parties < 2)) {
      a.status = 'failed'
      a.endedRound = runde
    }
  } else if (a.status === 'active' && parties < 2) {
    a.status = 'ended'
    a.endedRound = runde
  }
}

// Team `slot` accepts or declines the open agreement `id`. A second
// acceptance makes a proposal active from the NEXT round; a team that
// accepts an active agreement is bound from the next round as well.
// One answer per team (no second accept, no accept after a decline).
export function respondAgreement(gs, slot, id, accept, humanSlots) {
  if (!humanSlots.includes(slot)) return { error: 'NOT_HUMAN' }
  const a = openAgreement(gs, id)
  if (!a) return { error: 'NO_AGREEMENT' }
  if (a.responses[slot]) return { error: 'ALREADY_RESPONDED' }
  a.responses[slot] = { answer: accept ? 'accepted' : 'declined', runde: gs.runde }
  if (a.status === 'proposed' && partySlots(a).length >= 2) {
    a.status = 'active'
    a.activeFrom = gs.runde + 1
  }
  settle(a, humanSlots, gs.runde)
  changed(gs)
  return { agreement: a }
}

// A party leaves the open agreement `id` (any time). reason: 'withdrew', or
// 'left' when the team left the game. humanSlots: human teams after that.
export function withdrawAgreement(gs, slot, id, humanSlots, reason = 'withdrew') {
  const a = openAgreement(gs, id)
  if (!a) return { error: 'NO_AGREEMENT' }
  if (!isParty(a, slot)) return { error: 'NOT_A_PARTY' }
  a.withdrawals.push({ slot, runde: gs.runde, reason })
  settle(a, humanSlots, gs.runde)
  changed(gs)
  return { agreement: a }
}

// A team left the game for good (voluntary leave, the AI plays it now): it
// withdraws if it was a party, and an open proposal no longer waits for it.
// Returns true when the agreements changed.
export function leaveAgreement(gs, slot, humanSlots) {
  const a = currentAgreement(gs)
  if (!a) return false
  if (isParty(a, slot)) return !withdrawAgreement(gs, slot, a.id, humanSlots, 'left').error
  const before = a.status
  settle(a, humanSlots, gs.runde)
  if (a.status === before) return false
  changed(gs)
  return true
}

// true when team `slot` is bound by agreement `a` in round `runde`: a party
// that accepted before that round, once the agreement applies
export function isBound(a, slot, runde) {
  if (!a || a.status !== 'active' || a.activeFrom == null || runde < a.activeFrom) return false
  const r = a.responses?.[slot]
  return r?.answer === 'accepted' && r.runde < runde && !hasWithdrawn(a, slot)
}

// Compliance of the round just processed (gs.runde, after processRoundState,
// before advanceRound): per bound party its deep-sea ships as deployed this
// round and whether they kept the limit. byAI: the AI played the team this
// round (the human's connection had dropped). Reads the result of the round
// only; nothing here changes it.
export function recordAgreementRound(gs) {
  const a = currentAgreement(gs)
  if (!a || a.status !== 'active') return null
  const parties = partySlots(a).filter(slot => isBound(a, slot, gs.runde)).map(slot => {
    const team = gs.teams[slot]
    const deepSea = team?.deepSeaShips ?? 0
    return { slot, deepSea, kept: deepSea <= a.limit, byAI: !!team?.istKI }
  })
  if (parties.length === 0) return null
  const entry = { runde: gs.runde, parties }
  a.rounds.push(entry)
  changed(gs)
  return entry
}

// Every agreement's record of round `runde`: [{ agreement, parties }]
export function agreementRecordsOf(gs, runde) {
  return agreementsOf(gs).flatMap(a => (a.rounds || [])
    .filter(r => r.runde === runde).map(r => ({ agreement: a, parties: r.parties })))
}

// The agreements as a team sees them in 'Original (hidden stock)' mode during
// the game: kept / broken only, no ship numbers
export function hiddenAgreements(agreements) {
  return (agreements || []).map(a => ({
    ...a,
    rounds: (a.rounds || []).map(r => ({ ...r, parties: r.parties.map(p => ({ ...p, deepSea: null })) })),
  }))
}

// What became of the game's agreements (end screen, Learning Reflection):
// null when no agreement ever applied to a round. Otherwise
//   { kept, firstBreak: { slot, runde, byAI, limit } | null, limit,
//     parties: slots bound in at least one round, roundsApplied }
// kept = no party broke the limit in any round (AI-played rounds included:
// the team agreed, firstBreak.byAI says the AI played it then).
export function agreementOutcome(gs) {
  const applied = agreementsOf(gs).filter(a => (a.rounds || []).length > 0)
  if (applied.length === 0) return null
  let firstBreak = null
  const parties = new Set()
  let roundsApplied = 0
  for (const a of applied) {
    for (const r of a.rounds) {
      roundsApplied++
      for (const p of r.parties) {
        parties.add(p.slot)
        if (!p.kept && (!firstBreak || r.runde < firstBreak.runde)) firstBreak = { slot: p.slot, runde: r.runde, byAI: !!p.byAI, limit: a.limit }
      }
    }
  }
  return {
    kept: firstBreak == null,
    firstBreak,
    limit: (firstBreak ?? { limit: applied[0].limit }).limit,
    parties: [...parties].sort((x, y) => x - y),
    roundsApplied,
  }
}

// Kept / broken for team `slot` per round: { [runde]: true | false } (only
// rounds in which the team was bound)
export function keptByRound(gs, slot) {
  const out = {}
  for (const a of agreementsOf(gs)) {
    for (const r of a.rounds || []) {
      const p = r.parties.find(x => x.slot === slot)
      if (p) out[r.runde] = p.kept
    }
  }
  return out
}

// "A", "A and B", "A, B and C"
export function namesList(names) {
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

// Short notices for the changes from `prev` to `next` (agreement lists as a
// team gets them), for toasts: [{ id, msg }]. Own actions are not announced.
export function agreementNotices(prev, next, mySlot, teams) {
  const name = slot => teams?.[slot]?.name ?? `Team ${slot + 1}`
  const out = []
  for (const a of next || []) {
    const old = (prev || []).find(p => p.id === a.id)
    const rule = ruleText(a.limit)
    if (!old) {
      if (a.proposerSlot !== mySlot) out.push({ id: `${a.id}-proposed`, msg: `${name(a.proposerSlot)} proposes a fishing agreement: ${rule}. Accept or decline on the Dashboard.` })
      if (a.status === 'proposed') continue
    }
    const before = old ?? { responses: {}, withdrawals: [], status: 'proposed' }
    for (const [key, r] of Object.entries(a.responses)) {
      const slot = Number(key)
      if (before.responses[key] || slot === mySlot || slot === a.proposerSlot) continue
      if (r.answer === 'declined') out.push({ id: `${a.id}-declined-${slot}`, msg: `${name(slot)} declined the fishing agreement.` })
      else if (before.status === 'active') out.push({ id: `${a.id}-joined-${slot}`, msg: `${name(slot)} joined the fishing agreement.` })
    }
    for (const w of a.withdrawals.slice(before.withdrawals.length)) {
      if (w.slot === mySlot) continue
      out.push({ id: `${a.id}-withdrew-${w.slot}`, msg: `${name(w.slot)} ${w.reason === 'left' ? 'left the game and the agreement' : 'withdrew from the agreement'} in round ${w.runde}.` })
    }
    if (before.status !== a.status) {
      if (a.status === 'active') out.push({ id: `${a.id}-active`, msg: `Agreement accepted by ${partySlots(a).map(name).join(' and ')}: ${rule}, from round ${a.activeFrom}.` })
      if (a.status === 'ended') out.push({ id: `${a.id}-ended`, msg: 'The fishing agreement has ended: fewer than two parties are left.' })
      if (a.status === 'failed') out.push({ id: `${a.id}-failed`, msg: 'The fishing agreement was not accepted by a second team.' })
    }
  }
  return out
}

// "max 2 ships per team in the deep sea"
export function ruleText(limit) {
  return `max ${limit} ${limit === 1 ? 'ship' : 'ships'} per team in the deep sea`
}
