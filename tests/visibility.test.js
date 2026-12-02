// teamView (src/game/visibility.js): the one place that decides what a team
// sees of the game. 'full' (default): everything. 'hidden' ("Original (hidden
// stock)"): no stock signal except the own catch per ship, no other teams'
// catches or money — until the game is over.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { teamView, settingsView, isHiddenInfo } from '../src/game/visibility.js'
import { processRoundState, advanceRound, nwKey, rsKey } from '../src/game/rules.js'
import { makeState, makeTeam, decision } from './helpers.js'

beforeAll(() => { vi.spyOn(Math, 'random').mockReturnValue(0.5) })
afterAll(() => { vi.restoreAllMocks() })

// A game after `rounds` rounds; 4 teams with different allocations and an
// open auction listing, so every kind of data is present.
function playedGame({ infoMode, rounds = 4 } = {}) {
  const gs = makeState({ numTeams: 4, teams: Array.from({ length: 4 }, (_, i) => makeTeam(i, { istKI: i === 3, aiDifficulty: i === 3 ? 'easy' : null })) })
  if (infoMode) gs.params = { ...gs.params, infoMode }
  for (let r = 0; r < rounds; r++) {
    const decisions = { 0: decision(0, 1, 2), 1: decision(1, 2, 0), 2: decision(0, 0, 3, { newShipOrders: 1 }) }
    const { isOver } = processRoundState(gs, decisions)
    advanceRound(gs, isOver)
  }
  gs.auctionListings = [{ id: 'L1', sellerSlot: 1, sellerName: 'Team 2', ships: 1, askingPrice: 400, bids: { 0: 420 }, topBid: 420, topBidderSlot: 0, status: 'open' }]
  return gs
}

// Keys that carry the stock (directly or exactly derivable) — wherever they
// appear in a hidden-mode view, they must be null.
const STOCK_KEYS = new Set([
  'fischbestand', 'fischbestandExakt', 'gesamtFang', 'wetterfaktor', 'wachstum',
  'letzterGesamtFang', 'letzterWetterfaktor', 'catchFactor', 'startingFishStock',
])

function stockLeaks(value, path = '') {
  if (value == null || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([k, v]) => {
    const p = `${path}.${k}`
    if (STOCK_KEYS.has(k) && v != null) return [`${p} = ${JSON.stringify(v)}`]
    return stockLeaks(v, p)
  })
}

describe("teamView — 'full' information (default)", () => {
  it('shows every team the complete game state: the same object, unchanged', () => {
    for (const gs of [playedGame(), playedGame({ infoMode: 'full' })]) {
      const before = structuredClone(gs)
      for (let slot = 0; slot < 4; slot++) expect(teamView(gs, slot)).toBe(gs)
      expect(gs).toEqual(before)
      expect(isHiddenInfo(gs)).toBe(false)
    }
  })
  it('shows all stock data, all teams\' money and all round summaries', () => {
    const gs = playedGame({ infoMode: 'full' })
    const view = teamView(gs, 0)
    expect(view.fischbestand).toBe(gs.fischbestand)
    expect(view.verlauf.every(v => v.fischbestand != null && v.gesamtFang != null && v.wetterfaktor != null)).toBe(true)
    for (let i = 0; i < 4; i++) {
      expect(view.teams[i].bankBalance).toBe(gs.teams[i].bankBalance)
      expect(view.verlauf.at(-1)[rsKey(i)]).toBe(gs.verlauf.at(-1)[rsKey(i)])
    }
  })
})

describe("teamView — 'Original (hidden stock)'", () => {
  it('leaks no stock value anywhere in the view, for every team', () => {
    const gs = playedGame({ infoMode: 'hidden' })
    expect(stockLeaks(gs).length).toBeGreaterThan(20) // the scan finds them in the raw state
    for (let slot = 0; slot < 4; slot++) {
      expect(stockLeaks(teamView(gs, slot))).toEqual([])
    }
  })

  it("hides other teams' catches, balances, interest and net worth (now and in the history)", () => {
    const gs = playedGame({ infoMode: 'hidden' })
    const me = 1
    const view = teamView(gs, me)
    view.teams.forEach((t, i) => {
      if (i === me) return
      for (const key of ['bankBalance', 'netWorth', 'letzterFang', 'letzteZinsen', 'roundSummary']) expect(t[key], `${i}.${key}`).toBeNull()
      // fleets stay visible
      expect(t.fleet).toBe(gs.teams[i].fleet)
      expect(t.shipsInDelivery).toBe(gs.teams[i].shipsInDelivery)
      expect(t.name).toBe(gs.teams[i].name)
    })
    for (const entry of view.verlauf) {
      for (let i = 0; i < 4; i++) {
        if (i === me) continue
        expect(entry[nwKey(i)]).toBeNull()
        expect(entry[rsKey(i)]).toBeNull()
      }
      // only known keys: nothing else is copied into a history entry
      expect(Object.keys(entry).sort()).toEqual(
        ['runde', 'fischbestand', 'gesamtFang', 'wetterfaktor', 'wachstum', 'marketShipPrice',
          ...[0, 1, 2, 3].flatMap(i => [nwKey(i), rsKey(i)])].sort())
    }
  })

  it('keeps the own data, incl. the own catch per ship (the only stock signal)', () => {
    const gs = playedGame({ infoMode: 'hidden' })
    const me = 0
    const view = teamView(gs, me)
    const own = view.teams[me]
    expect(own.bankBalance).toBe(gs.teams[me].bankBalance)
    expect(own.netWorth).toBe(gs.teams[me].netWorth)
    expect(own.letzterFang).toBe(gs.teams[me].letzterFang)
    view.verlauf.forEach((entry, k) => {
      const real = gs.verlauf[k][rsKey(me)]
      const rs = entry[rsKey(me)]
      expect(entry[nwKey(me)]).toBe(gs.verlauf[k][nwKey(me)])
      expect(rs.fang).toBe(real.fang)
      expect(rs.coastalFang).toBe(real.coastalFang)
      expect(rs.deepSeaFang).toBe(real.deepSeaFang)
      expect(rs.finalBalance).toBe(real.finalBalance)
      expect(rs.wetterfaktor).toBeNull() // catch ÷ weather would give the exact density
      expect(entry.marketShipPrice).toBe(gs.verlauf[k].marketShipPrice) // public
    })
    // public market data stays
    expect(view.auctionListings).toEqual(gs.auctionListings)
    expect(view.marketShipPrice).toBe(gs.marketShipPrice)
    expect(view.params.maxFishPopulation).toBe(gs.params.maxFishPopulation)
  })

  it('never modifies the server state', () => {
    const gs = playedGame({ infoMode: 'hidden' })
    const before = structuredClone(gs)
    for (let slot = 0; slot < 4; slot++) teamView(gs, slot)
    expect(gs).toEqual(before)
  })

  it('before the first round: no stock and no starting stock', () => {
    const gs = playedGame({ infoMode: 'hidden', rounds: 0 })
    const view = teamView(gs, 0)
    expect(view.fischbestand).toBeNull()
    expect(view.params.startingFishStock).toBeNull()
    expect(stockLeaks(view)).toEqual([])
  })

  it('reveals everything once the game is over (debriefing)', () => {
    const gs = playedGame({ infoMode: 'hidden', rounds: 20 })
    expect(gs.phase).toBe('ende')
    expect(isHiddenInfo(gs)).toBe(false)
    for (let slot = 0; slot < 4; slot++) expect(teamView(gs, slot)).toBe(gs)
  })

  it('room settings: the starting stock is not sent in hidden mode', () => {
    const settings = { infoMode: 'hidden', startingFish: 4000, maxFishPopulation: 6000 }
    expect(settingsView(settings).startingFish).toBeNull()
    expect(settings.startingFish).toBe(4000)
    const full = { infoMode: 'full', startingFish: 4000 }
    expect(settingsView(full)).toBe(full)
  })
})

describe('teamView — call sites', () => {
  it('requires the slot index of the viewing team', () => {
    const gs = makeState()
    expect(() => teamView(gs)).toThrow(TypeError)
    expect(() => teamView(gs, null)).toThrow(TypeError)
  })
})
