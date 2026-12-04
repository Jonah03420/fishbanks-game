// Pre-filled zone allocation (src/hooks/useDecisionDraft.js): last round's
// allocation fitted to the current fleet, capped by my active fishing
// agreement; only the form default.
import { describe, it, expect } from 'vitest'
import { prefillAllocation, capDeepSea, agreementCap, reapplyCap } from '../src/hooks/useDecisionDraft.js'
import { proposeAgreement, respondAgreement, withdrawAgreement } from '../src/game/agreement.js'
import { makeState } from './helpers.js'

const team = (fleet, h, c, d) => ({ fleet, harborShips: h, coastalShips: c, deepSeaShips: d })

describe('prefillAllocation', () => {
  it('before the first round: whole fleet in the deep sea (as before)', () => {
    expect(prefillAllocation(team(3, 0, 0, 0))).toEqual({ harbor: 0, coastal: 0, deep: 3 })
    expect(prefillAllocation(undefined)).toEqual({ harbor: 0, coastal: 0, deep: 0 })
  })
  it('same fleet: last round\'s allocation', () => {
    expect(prefillAllocation(team(4, 1, 2, 1))).toEqual({ harbor: 1, coastal: 2, deep: 1 })
  })
  it('bigger fleet (ships delivered): the new ships go to the harbor', () => {
    expect(prefillAllocation(team(6, 1, 2, 1))).toEqual({ harbor: 3, coastal: 2, deep: 1 })
  })
  it('smaller fleet (ships sold): cut from deep sea, then coastal (round rule)', () => {
    expect(prefillAllocation(team(2, 1, 2, 1))).toEqual({ harbor: 1, coastal: 1, deep: 0 })
  })
})

describe('prefill with an active fishing agreement', () => {
  it('at most N ships in the deep sea, the surplus goes to the harbor', () => {
    expect(prefillAllocation(team(3, 0, 0, 3), 2)).toEqual({ harbor: 1, coastal: 0, deep: 2 })
    expect(prefillAllocation(team(3, 0, 0, 0), 0)).toEqual({ harbor: 3, coastal: 0, deep: 0 })
    expect(prefillAllocation(team(6, 1, 2, 1), 0)).toEqual({ harbor: 4, coastal: 2, deep: 0 })
  })
  it('an allocation within the limit stays as it is; no cap changes nothing', () => {
    expect(prefillAllocation(team(4, 1, 2, 1), 2)).toEqual({ harbor: 1, coastal: 2, deep: 1 })
    expect(prefillAllocation(team(3, 0, 0, 3), null)).toEqual({ harbor: 0, coastal: 0, deep: 3 })
    expect(capDeepSea({ harbor: 0, coastal: 1, deep: 2 }, 2)).toEqual({ harbor: 0, coastal: 1, deep: 2 })
  })

  const humans = [0, 1, 2]
  const game = () => { const gs = makeState({ numTeams: 4 }); gs.agreements = []; gs.agreementRev = 0; return gs }
  it('agreementCap: the limit only for a party of an active agreement', () => {
    const gs = game()
    const { agreement: a } = proposeAgreement(gs, 0, 2, humans)
    expect(agreementCap(gs, 0)).toBeNull() // proposed, not active yet
    respondAgreement(gs, 1, a.id, true, humans)
    respondAgreement(gs, 2, a.id, false, humans)
    expect(agreementCap(gs, 0)).toBe(2) // proposer
    expect(agreementCap(gs, 1)).toBe(2)
    expect(agreementCap(gs, 2)).toBeNull() // declined
    expect(agreementCap(gs, 3)).toBeNull() // AI team, never a party
    expect(agreementCap(gs, null)).toBeNull()
    withdrawAgreement(gs, 1, a.id, humans)
    expect(agreementCap(gs, 0)).toBeNull() // ended: fewer than two parties
    expect(agreementCap(makeState(), 0)).toBeNull() // no agreements at all
  })

  const alloc = { harbor: 0, coastal: 0, deep: 3 }
  it('re-applied when the agreement becomes active during an unconfirmed round', () => {
    expect(reapplyCap(alloc, { myCap: 2, capApplied: null, touched: false, submitted: false })).toEqual({ harbor: 1, coastal: 0, deep: 2 })
  })
  it('not re-applied once I changed the allocation, after Confirm, or when the cap is gone', () => {
    expect(reapplyCap(alloc, { myCap: 2, capApplied: null, touched: true, submitted: false })).toBeNull()
    expect(reapplyCap(alloc, { myCap: 2, capApplied: null, touched: false, submitted: true })).toBeNull()
    expect(reapplyCap(alloc, { myCap: null, capApplied: 2, touched: false, submitted: false })).toBeNull()
    expect(reapplyCap(alloc, { myCap: 2, capApplied: 2, touched: false, submitted: false })).toBeNull()
  })
})
