// aiView (src/game/aiView.js): AI teams decide on the same information as a
// human team — with hidden stock on their own catch per ship, not on the
// real stock.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { aiView, ownStockEstimates } from '../src/game/aiView.js'
import { processRoundState, advanceRound, rsKey } from '../src/game/rules.js'
import { kiDecisionEasy, kiDecisionHard, kiAuctionBidDecision, kiListingDecision } from '../src/game/fishLogic.js'
import { makeState, makeTeam, decision } from './helpers.js'

beforeEach(() => { vi.spyOn(Math, 'random').mockReturnValue(0.5) })
afterEach(() => { vi.restoreAllMocks() })

function game(infoMode, rounds = 3) {
  const gs = makeState({ numTeams: 4, teams: Array.from({ length: 4 }, (_, i) => makeTeam(i, { istKI: i > 0, aiDifficulty: i % 2 ? 'hard' : 'easy' })) })
  gs.params = { ...gs.params, infoMode }
  for (let r = 0; r < rounds; r++) {
    const { isOver } = processRoundState(gs, { 0: decision(0, 1, 2) })
    advanceRound(gs, isOver)
  }
  return gs
}

describe('aiView', () => {
  it("'full' mode: the AI sees the server state itself (no copy)", () => {
    const gs = game('full')
    for (let slot = 0; slot < 4; slot++) expect(aiView(gs, slot)).toBe(gs)
  })

  it('hidden stock: the AI estimate comes from its own catch per ship only', () => {
    const gs = game('hidden')
    const slot = 1
    const view = aiView(gs, slot)
    const est = ownStockEstimates(view, slot)
    // estimate of each round = (own catch / max catch)² · capacity
    gs.verlauf.forEach((v, i) => {
      const rs = v[rsKey(slot)]
      const maxCatch = rs.coastalShips * 15 + rs.deepSeaShips * 25
      expect(est[i]).toBeCloseTo((rs.fang / maxCatch) ** 2 * 6000, 6)
      expect(view.verlauf[i].fischbestand).toBe(est[i])
    })
    expect(view.fischbestand).toBe(est[est.length - 1])
    expect(view.fischbestand).not.toBe(gs.fischbestand)
    // the AI's view of the other teams is the human one: no balances
    expect(view.teams[2].bankBalance).toBeNull()
  })

  it('before the first catch the AI assumes an untouched fishery', () => {
    const gs = game('hidden', 0)
    expect(aiView(gs, 1).fischbestand).toBe(gs.params.maxFishPopulation)
  })

  it('hidden stock: AI decisions do not depend on the real stock', () => {
    const a = game('hidden')
    const b = structuredClone(a)
    // same history, very different real stock now
    a.fischbestand = 5900; a.fischbestandExakt = 5900
    b.fischbestand = 100;  b.fischbestandExakt = 100
    for (const slot of [1, 2, 3]) {
      const va = aiView(a, slot), vb = aiView(b, slot)
      for (const fn of [kiDecisionEasy, kiDecisionHard]) {
        expect(fn(va.teams[slot], va, a.params)).toEqual(fn(vb.teams[slot], vb, b.params))
      }
      const listing = { status: 'open', ships: 1, askingPrice: 300, topBid: null, sellerSlot: 0 }
      expect(kiAuctionBidDecision(va.teams[slot], listing, va, a.params)).toEqual(kiAuctionBidDecision(vb.teams[slot], listing, vb, b.params))
      expect(kiListingDecision(va.teams[slot], va, a.params)).toEqual(kiListingDecision(vb.teams[slot], vb, b.params))
    }
  })

  it("'full' mode: the same check DOES see the real stock (control)", () => {
    const a = game('full')
    const b = structuredClone(a)
    a.fischbestand = 5900
    b.fischbestand = 100
    const dA = kiDecisionEasy(aiView(a, 1).teams[1], aiView(a, 1), a.params)
    const dB = kiDecisionEasy(aiView(b, 1).teams[1], aiView(b, 1), b.params)
    expect(dA).not.toEqual(dB)
  })
})
