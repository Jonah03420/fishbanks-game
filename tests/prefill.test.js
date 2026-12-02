// Pre-filled zone allocation (src/hooks/useDecisionDraft.js): last round's
// allocation fitted to the current fleet; only the form default.
import { describe, it, expect } from 'vitest'
import { prefillAllocation } from '../src/hooks/useDecisionDraft.js'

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
