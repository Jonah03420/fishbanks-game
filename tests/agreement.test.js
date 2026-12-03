// Non-binding fishing agreements (src/game/agreement.js): proposal, answers,
// withdrawal, per-round compliance, what each team sees (teamView), the end
// screen data, the CSV column and the reflection text. The round rules must
// not change: an agreement is shown and monitored, never enforced.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import {
  proposeAgreement, respondAgreement, withdrawAgreement, leaveAgreement, currentAgreement,
  partySlots, isBound, recordAgreementRound, agreementRecordsOf, agreementOutcome, keptByRound,
  agreementNotices, hiddenAgreements, namesList, ruleText, AGREEMENT_ERRORS,
} from '../src/game/agreement.js'
import { teamView } from '../src/game/visibility.js'
import { processRoundState, advanceRound } from '../src/game/rules.js'
import { reflection } from '../src/game/reflection.js'
import { fisheryCsv, fisheryColumns } from '../src/lib/fisheryData.js'
import { makeState, makeTeam, decision } from './helpers.js'

beforeAll(() => { vi.spyOn(Math, 'random').mockReturnValue(0.5) })
afterAll(() => { vi.restoreAllMocks() })

// 4 teams: 0–2 human, 3 AI
function game({ infoMode, maxRunden = 10 } = {}) {
  const gs = makeState({ numTeams: 4, maxRunden, teams: Array.from({ length: 4 }, (_, i) => makeTeam(i, { istKI: i === 3, aiDifficulty: i === 3 ? 'easy' : null })) })
  gs.agreements = []
  gs.agreementRev = 0
  if (infoMode) gs.params = { ...gs.params, infoMode }
  return gs
}
const HUMANS = [0, 1, 2]

// One round as the server plays it: rules, then the agreement record
function playRound(gs, decisions) {
  const { isOver } = processRoundState(gs, decisions)
  recordAgreementRound(gs)
  advanceRound(gs, isOver)
}
// team 0: 3 deep sea, team 1: 2 deep sea + 1 harbor, team 2: 1 coastal + 2 deep
const DECISIONS = () => ({ 0: decision(0, 0, 3), 1: decision(1, 0, 2), 2: decision(0, 1, 2) })

describe('proposal', () => {
  it('validates the limit, the team and that only one agreement is open', () => {
    const gs = game()
    for (const bad of [-1, 11, 2.5, '2', null, undefined, NaN]) {
      expect(proposeAgreement(gs, 0, bad, HUMANS).error).toBe('LIMIT_RANGE')
    }
    expect(proposeAgreement(gs, 3, 2, HUMANS).error).toBe('NOT_HUMAN') // AI slot
    expect(proposeAgreement(gs, 0, 2, [0]).error).toBe('NEED_TWO_HUMANS')
    expect(gs.agreements).toHaveLength(0)
    const { agreement } = proposeAgreement(gs, 0, 0, HUMANS) // 0 is a valid limit
    expect(agreement).toMatchObject({ id: 'a1', limit: 0, proposerSlot: 0, proposedRound: 1, status: 'proposed', activeFrom: null })
    expect(partySlots(agreement)).toEqual([0]) // the proposer accepts its own proposal
    expect(proposeAgreement(gs, 1, 2, HUMANS).error).toBe('ALREADY_OPEN')
    expect(gs.agreementRev).toBe(1)
  })

  it('no proposal in the last round', () => {
    const gs = game({ maxRunden: 3 })
    gs.runde = 3
    expect(proposeAgreement(gs, 0, 2, HUMANS).error).toBe('LAST_ROUND')
  })

  it('every error code has a message', () => {
    for (const code of ['LIMIT_RANGE', 'ALREADY_OPEN', 'LAST_ROUND', 'NEED_TWO_HUMANS', 'NOT_HUMAN', 'NO_AGREEMENT', 'ALREADY_RESPONDED', 'NOT_A_PARTY', 'BAD_REQUEST']) {
      expect(AGREEMENT_ERRORS[code]).toMatch(/\w/)
    }
  })
})

describe('answers and withdrawal', () => {
  it('a second acceptance makes it active from the next round; one answer per team', () => {
    const gs = game()
    proposeAgreement(gs, 0, 2, HUMANS)
    expect(respondAgreement(gs, 0, 'a1', true, HUMANS).error).toBe('ALREADY_RESPONDED')
    expect(respondAgreement(gs, 1, 'a9', true, HUMANS).error).toBe('NO_AGREEMENT')
    expect(respondAgreement(gs, 3, 'a1', true, HUMANS).error).toBe('NOT_HUMAN')
    const a = respondAgreement(gs, 1, 'a1', true, HUMANS).agreement
    expect(a).toMatchObject({ status: 'active', activeFrom: 2 })
    expect(respondAgreement(gs, 1, 'a1', true, HUMANS).error).toBe('ALREADY_RESPONDED') // no double accept
    expect(respondAgreement(gs, 2, 'a1', false, HUMANS).agreement.responses[2].answer).toBe('declined')
    expect(respondAgreement(gs, 2, 'a1', true, HUMANS).error).toBe('ALREADY_RESPONDED') // no accept after a decline
    expect(withdrawAgreement(gs, 2, 'a1', HUMANS).error).toBe('NOT_A_PARTY')
    expect(partySlots(a)).toEqual([0, 1])
  })

  it('a proposal fails when every other human team declines, or the proposer withdraws', () => {
    const gs = game()
    proposeAgreement(gs, 0, 2, HUMANS)
    respondAgreement(gs, 1, 'a1', false, HUMANS)
    expect(currentAgreement(gs).status).toBe('proposed') // team 2 has not answered yet
    respondAgreement(gs, 2, 'a1', false, HUMANS)
    expect(gs.agreements[0]).toMatchObject({ status: 'failed', endedRound: 1 })
    expect(currentAgreement(gs)).toBeNull()
    // a new proposal is possible again; the proposer withdraws it
    expect(proposeAgreement(gs, 1, 3, HUMANS).agreement.id).toBe('a2')
    withdrawAgreement(gs, 1, 'a2', HUMANS)
    expect(gs.agreements[1].status).toBe('failed')
  })

  it('an active agreement ends below two parties; withdrawals keep who and when', () => {
    const gs = game()
    proposeAgreement(gs, 0, 2, HUMANS)
    respondAgreement(gs, 1, 'a1', true, HUMANS)
    gs.runde = 4
    withdrawAgreement(gs, 1, 'a1', HUMANS)
    expect(gs.agreements[0]).toMatchObject({ status: 'ended', endedRound: 4, withdrawals: [{ slot: 1, runde: 4, reason: 'withdrew' }] })
    expect(withdrawAgreement(gs, 0, 'a1', HUMANS).error).toBe('NO_AGREEMENT')
  })

  it('leaving the game for good withdraws a party; a pending proposal stops waiting for the team', () => {
    const gs = game()
    proposeAgreement(gs, 0, 2, HUMANS)
    respondAgreement(gs, 1, 'a1', true, HUMANS)
    respondAgreement(gs, 2, 'a1', true, HUMANS)
    expect(leaveAgreement(gs, 2, [0, 1])).toBe(true)
    expect(gs.agreements[0].withdrawals).toEqual([{ slot: 2, runde: 1, reason: 'left' }])
    expect(gs.agreements[0].status).toBe('active')

    const g2 = game()
    proposeAgreement(g2, 0, 2, HUMANS)
    respondAgreement(g2, 1, 'a1', false, HUMANS)
    expect(leaveAgreement(g2, 2, [0, 1])).toBe(true) // team 2 was the last one to answer
    expect(g2.agreements[0].status).toBe('failed')
    expect(leaveAgreement(g2, 2, [0, 1])).toBe(false)
  })
})

describe('monitoring', () => {
  it('binds parties from activeFrom, a late joiner from the round after it accepted', () => {
    const gs = game()
    proposeAgreement(gs, 0, 2, HUMANS)
    respondAgreement(gs, 1, 'a1', true, HUMANS)
    const a = currentAgreement(gs)
    expect([isBound(a, 0, 1), isBound(a, 0, 2), isBound(a, 1, 2)]).toEqual([false, true, true])
    gs.runde = 2
    respondAgreement(gs, 2, 'a1', true, HUMANS)
    expect([isBound(a, 2, 2), isBound(a, 2, 3)]).toEqual([false, true])
    expect(isBound(a, 3, 3)).toBe(false) // AI team: never a party
  })

  it('records kept / broken per bound party from the deployed deep-sea ships', () => {
    const gs = game()
    proposeAgreement(gs, 0, 2, HUMANS)
    respondAgreement(gs, 1, 'a1', true, HUMANS)
    playRound(gs, DECISIONS()) // round 1: not active yet
    expect(gs.agreements[0].rounds).toEqual([])
    playRound(gs, DECISIONS())
    expect(agreementRecordsOf(gs, 2)[0].parties).toEqual([
      { slot: 0, deepSea: 3, kept: false, byAI: false },
      { slot: 1, deepSea: 2, kept: true, byAI: false },
    ])
    // the AI plays team 1 (dropped connection): still recorded, marked byAI
    gs.teams[1].istKI = true
    gs.teams[1].aiDifficulty = 'easy'
    playRound(gs, { 0: decision(1, 0, 2), 2: decision(0, 1, 2) })
    expect(agreementRecordsOf(gs, 3)[0].parties[1]).toMatchObject({ slot: 1, byAI: true })
    expect(agreementRecordsOf(gs, 3)[0].parties[0]).toMatchObject({ slot: 0, deepSea: 2, kept: true })
  })

  it('never changes the round result (same state with and without an agreement)', () => {
    const plain = game()
    const withAgreement = game()
    proposeAgreement(withAgreement, 0, 0, HUMANS)
    respondAgreement(withAgreement, 1, 'a1', true, HUMANS)
    for (let r = 0; r < 4; r++) { playRound(plain, DECISIONS()); playRound(withAgreement, DECISIONS()) }
    const strip = gs => { const rest = { ...gs }; delete rest.agreements; delete rest.agreementRev; return rest }
    expect(strip(withAgreement)).toEqual(strip(plain))
    expect(withAgreement.agreements[0].rounds).toHaveLength(3)
  })
})

describe('what each team sees', () => {
  function playedWithAgreement(infoMode) {
    const gs = game({ infoMode })
    proposeAgreement(gs, 0, 2, HUMANS)
    respondAgreement(gs, 1, 'a1', true, HUMANS)
    for (let r = 0; r < 3; r++) playRound(gs, DECISIONS())
    return gs
  }

  it('full information: the agreement with the deep-sea numbers (same object)', () => {
    const gs = playedWithAgreement()
    expect(teamView(gs, 2)).toBe(gs)
    expect(teamView(gs, 2).agreements[0].rounds[0].parties[0].deepSea).toBe(3)
  })

  it('Original (hidden stock): kept / broken only, no numbers; the server state keeps them', () => {
    const gs = playedWithAgreement('hidden')
    const view = teamView(gs, 2)
    const parties = view.agreements.flatMap(a => a.rounds.flatMap(r => r.parties))
    expect(parties.length).toBe(4)
    expect(parties.every(p => p.deepSea === null && typeof p.kept === 'boolean')).toBe(true)
    expect(gs.agreements[0].rounds[0].parties[0].deepSea).toBe(3)
    expect(hiddenAgreements(undefined)).toEqual([])
    // the end of the game reveals everything
    gs.phase = 'ende'
    expect(teamView(gs, 2).agreements[0].rounds[0].parties[0].deepSea).toBe(3)
  })
})

describe('end screen, CSV and reflection', () => {
  it('outcome: first break, or kept by all parties; null when nothing applied', () => {
    const gs = game()
    expect(agreementOutcome(gs)).toBeNull()
    proposeAgreement(gs, 0, 2, HUMANS)
    respondAgreement(gs, 1, 'a1', true, HUMANS)
    playRound(gs, DECISIONS())
    expect(agreementOutcome(gs)).toBeNull() // proposed / active, but never applied to a round
    playRound(gs, { 0: decision(1, 0, 2), 1: decision(1, 0, 2), 2: decision(0, 0, 3) })
    expect(agreementOutcome(gs)).toEqual({ kept: true, firstBreak: null, limit: 2, parties: [0, 1], roundsApplied: 1 })
    playRound(gs, DECISIONS())
    playRound(gs, { 0: decision(1, 0, 2), 1: decision(0, 0, 3), 2: decision(0, 0, 3) })
    expect(agreementOutcome(gs)).toMatchObject({ kept: false, firstBreak: { slot: 0, runde: 3, byAI: false, limit: 2 }, roundsApplied: 3 })
    expect(keptByRound(gs, 1)).toEqual({ 2: true, 3: true, 4: false })
    expect(keptByRound(gs, 2)).toEqual({})
  })

  it('CSV: "Agreement Kept" column (yes / no) only for a team that was bound', () => {
    const gs = game()
    proposeAgreement(gs, 0, 2, HUMANS)
    respondAgreement(gs, 1, 'a1', true, HUMANS)
    for (let r = 0; r < 3; r++) playRound(gs, DECISIONS())
    const rows = fisheryCsv(gs, 0).replace(/^\uFEFF/, '').trimEnd().split('\r\n').map(l => l.split(','))
    const col = rows[0].indexOf('Agreement Kept')
    expect(col).toBeGreaterThan(0)
    expect(rows.slice(1).map(r => r[col])).toEqual(['', '', 'no', 'no']) // start row, round 1 (not bound), rounds 2–3
    expect(fisheryCsv(gs, 1)).toMatch(/,yes\r\n.*,yes\r\n$/s)
    expect(fisheryColumns(gs, 2).map(c => c.id)).not.toContain('agreementKept')
    expect(fisheryColumns(gs, null).map(c => c.id)).not.toContain('agreementKept')
    // hidden mode: kept / broken stays in the CSV (no numbers involved)
    const hidden = game({ infoMode: 'hidden' })
    proposeAgreement(hidden, 0, 2, HUMANS)
    respondAgreement(hidden, 1, 'a1', true, HUMANS)
    for (let r = 0; r < 2; r++) playRound(hidden, DECISIONS())
    expect(fisheryCsv(teamView(hidden, 1), 1).split('\r\n')[0]).toMatch(/Agreement Kept$/)
  })

  it('reflection card 3 uses the agreement; unchanged without one', () => {
    const none = game()
    for (let r = 0; r < 2; r++) playRound(none, DECISIONS())
    expect(reflection({ ...none, phase: 'ende' }, 0)).toMatchObject({ cooperationStatus: null })
    expect(reflection(none, 0).cooperation).toMatch(/; a shared limit only helps if every team keeps it, and nothing in the game enforces it\.$/)

    const broken = game()
    proposeAgreement(broken, 0, 2, HUMANS)
    respondAgreement(broken, 1, 'a1', true, HUMANS)
    for (let r = 0; r < 3; r++) playRound(broken, DECISIONS())
    const rb = reflection(broken, 1)
    expect(rb.cooperationStatus).toBe('Agreement broken')
    expect(rb.cooperation).toMatch(/^Team 1 and Team 2 agreed on max 2 ships per team in the deep sea; Team 1 broke it first in round 2\./)

    const kept = game()
    proposeAgreement(kept, 1, 2, HUMANS)
    respondAgreement(kept, 2, 'a1', true, HUMANS)
    for (let r = 0; r < 3; r++) playRound(kept, DECISIONS())
    const rk = reflection(kept, 1)
    expect(rk.cooperationStatus).toBe('Agreement kept')
    expect(rk.cooperation).toMatch(/^Team 2 and Team 3 agreed on max 2 ships per team in the deep sea and kept it in all 2 rounds it applied/)

    const neverApplied = game()
    proposeAgreement(neverApplied, 0, 2, HUMANS)
    playRound(neverApplied, DECISIONS())
    expect(reflection(neverApplied, 0).cooperation).toMatch(/^A fishing agreement was proposed, but it never applied to a round\./)
  })
})

describe('notices and texts', () => {
  it('announces other teams\' actions, not my own', () => {
    const teams = Array.from({ length: 4 }, (_, i) => makeTeam(i))
    const gs = game()
    const step = fn => { const before = structuredClone(gs.agreements); fn(); return [before, structuredClone(gs.agreements)] }
    let [prev, next] = step(() => proposeAgreement(gs, 0, 2, HUMANS))
    expect(agreementNotices(prev, next, 1, teams).map(n => n.msg)).toEqual(['Team 1 proposes a fishing agreement: max 2 ships per team in the deep sea. Accept or decline on the Dashboard.'])
    expect(agreementNotices(prev, next, 0, teams)).toEqual([])
    ;[prev, next] = step(() => respondAgreement(gs, 1, 'a1', true, HUMANS))
    expect(agreementNotices(prev, next, 2, teams).map(n => n.msg)).toEqual(['Agreement accepted by Team 1 and Team 2: max 2 ships per team in the deep sea, from round 2.'])
    ;[prev, next] = step(() => respondAgreement(gs, 2, 'a1', false, HUMANS))
    expect(agreementNotices(prev, next, 0, teams).map(n => n.msg)).toEqual(['Team 3 declined the fishing agreement.'])
    ;[prev, next] = step(() => withdrawAgreement(gs, 1, 'a1', HUMANS))
    expect(agreementNotices(prev, next, 0, teams).map(n => n.msg)).toEqual([
      'Team 2 withdrew from the agreement in round 1.',
      'The fishing agreement has ended: fewer than two parties are left.',
    ])
  })

  it('texts', () => {
    expect(ruleText(1)).toBe('max 1 ship per team in the deep sea')
    expect(ruleText(0)).toBe('max 0 ships per team in the deep sea')
    expect([namesList([]), namesList(['A']), namesList(['A', 'B']), namesList(['A', 'B', 'C'])]).toEqual(['', 'A', 'A and B', 'A, B and C'])
  })
})
