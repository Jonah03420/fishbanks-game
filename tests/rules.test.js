// Unit tests for the core round rules (src/game/rules.js, src/game/fishLogic.js).
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  processRoundState, advanceRound, settleListing,
  rawZoneCatch, catchCapFactor, cappedCatch, interestOnMinBalance, maxNewOrders,
  nextMarketPrice, emergencyPrices, nwKey, rsKey, MAX_CATCH_PER_SHIP,
} from '../src/game/rules.js'
import {
  GAME_CONFIG, berechneFischbestandExakt, berechneFischbestand, korrigiereZonenzuteilung, istKollabiert,
} from '../src/game/fishLogic.js'
import { rankOf } from '../src/game/ranking.js'
import { makeState, makeTeam, decision, allTeams } from './helpers.js'

const P = makeState().params
const K = GAME_CONFIG.maxFischbestand // 6,000

// Weather and AI use Math.random; fix it so rounds are reproducible
beforeEach(() => { vi.spyOn(Math, 'random').mockReturnValue(0.5) })
afterEach(() => { vi.restoreAllMocks() })

describe('fish growth (logistic, decimal)', () => {
  it('N + 1 = N − catch + r · N · (1 − N/K)', () => {
    expect(berechneFischbestandExakt(4000, 400, P)).toBeCloseTo(4000 - 400 + 0.05 * 4000 * (1 - 4000 / K), 10)
  })
  it('no growth at capacity, never above capacity', () => {
    expect(berechneFischbestandExakt(K, 0, P)).toBe(K)
    expect(berechneFischbestandExakt(5990, 0, P)).toBeLessThanOrEqual(K)
  })
  it('never negative', () => {
    expect(berechneFischbestandExakt(100, 500, P)).toBe(0)
  })
  it('a small stock recovers slowly (no floor at ≤ 10 fish)', () => {
    let n = 5
    for (let i = 0; i < 20; i++) n = berechneFischbestandExakt(n, 0, P)
    expect(n).toBeGreaterThan(13)
    expect(n).toBeLessThan(14)
    expect(berechneFischbestand(5, 0, P)).toBe(5) // the rounded variant would stay at 5
  })
})

describe('catch per zone', () => {
  it('ships · max per ship · √(stock/K) · weather', () => {
    expect(rawZoneCatch(3, MAX_CATCH_PER_SHIP.deep, K, K, 1)).toBe(75)
    expect(rawZoneCatch(2, MAX_CATCH_PER_SHIP.coastal, K / 4, K, 1)).toBeCloseTo(2 * 15 * 0.5, 10)
    expect(rawZoneCatch(1, 25, 4000, K, 1.1)).toBeCloseTo(25 * Math.sqrt(4000 / K) * 1.1, 10)
  })
  it('max 15 (coastal) / 25 (deep sea) fish per ship', () => {
    expect(MAX_CATCH_PER_SHIP).toEqual({ coastal: 15, deep: 25 })
  })
  it('harbor ships catch nothing but pay 50 €', () => {
    const gs = makeState({ numTeams: 1 })
    processRoundState(gs, { 0: decision(3, 0, 0) })
    const rs = gs.teams[0].roundSummary
    expect(rs.fang).toBe(0)
    expect(rs.opCosts).toBe(3 * 50)
  })
  it('a round uses each zone formula with the round weather', () => {
    const gs = makeState({ numTeams: 1 })
    processRoundState(gs, { 0: decision(0, 1, 2) })
    const rs = gs.teams[0].roundSummary
    expect(rs.coastalFang).toBe(Math.round(rawZoneCatch(1, 15, 4000, K, rs.wetterfaktor)))
    expect(rs.deepSeaFang).toBe(Math.round(rawZoneCatch(2, 25, 4000, K, rs.wetterfaktor)))
    expect(rs.fishRevenue).toBe(rs.fang * 20)
  })
})

describe('catch cap', () => {
  it('no scaling while the rounded total fits the stock', () => {
    expect(catchCapFactor([10.4, 20.2], 100)).toBe(1)
    expect(cappedCatch(10.4, 1)).toBe(10)
  })
  it('scales every catch by stock / raw total, rounded down', () => {
    const f = catchCapFactor([60, 60], 100)
    expect(f).toBeCloseTo(100 / 120, 12)
    expect(cappedCatch(60, f)).toBe(50)
  })
  it('total catch of a round never exceeds the stock', () => {
    const gs = makeState({ numTeams: 6, stock: 95, teams: Array.from({ length: 6 }, (_, i) => makeTeam(i, { fleet: 30 })) })
    processRoundState(gs, allTeams(gs, decision(0, 0, 30)))
    const total = gs.verlauf[0].gesamtFang
    expect(total).toBeLessThanOrEqual(95)
    expect(gs.teams[0].roundSummary.catchFactor).toBeLessThan(1)
    expect(gs.teams.every(t => t.roundSummary.fishRevenue === t.roundSummary.fang * 20)).toBe(true)
    expect(gs.fischbestandExakt).toBeGreaterThan(0) // growth on top of the remaining stock
  })
})

describe('allocation check (harbor + coastal + deep = fleet)', () => {
  it('unallocated ships go to the harbor', () => {
    expect(korrigiereZonenzuteilung(0, 0, 0, 3)).toEqual({ harbor: 3, coastal: 0, deep: 0, adjusted: true })
    expect(korrigiereZonenzuteilung(0, 1, 1, 3)).toEqual({ harbor: 1, coastal: 1, deep: 1, adjusted: true })
  })
  it('over-allocation is cut from deep sea first, then coastal, then harbor', () => {
    expect(korrigiereZonenzuteilung(0, 0, 50, 3)).toEqual({ harbor: 0, coastal: 0, deep: 3, adjusted: true })
    expect(korrigiereZonenzuteilung(2, 2, 2, 3)).toEqual({ harbor: 2, coastal: 1, deep: 0, adjusted: true })
    expect(korrigiereZonenzuteilung(5, 0, 0, 3)).toEqual({ harbor: 3, coastal: 0, deep: 0, adjusted: true })
  })
  it('a matching allocation is unchanged', () => {
    expect(korrigiereZonenzuteilung(1, 1, 1, 3)).toEqual({ harbor: 1, coastal: 1, deep: 1, adjusted: false })
  })
  it('a round charges the corrected allocation and reports the submitted one', () => {
    const gs = makeState({ numTeams: 1 })
    processRoundState(gs, { 0: decision(0, 0, 50) })
    const rs = gs.teams[0].roundSummary
    expect([rs.harborShips, rs.coastalShips, rs.deepSeaShips]).toEqual([0, 0, 3])
    expect(rs.opCosts).toBe(3 * 250)
    expect(rs.requestedAllocation).toEqual({ harbor: 0, coastal: 0, deep: 50 })
  })
})

describe('interest on the minimum balance', () => {
  it('+2 % on a positive, −5 % on a negative minimum balance', () => {
    expect(interestOnMinBalance(4550, 0.02)).toBe(91)
    expect(interestOnMinBalance(0, 0.02)).toBe(0)
    expect(interestOnMinBalance(-1000, 0.02)).toBe(-50)
  })
  it('uses the lowest balance of the round (after op costs, before revenue)', () => {
    // 100 € start, 3 deep-sea ships: −750 € op costs → minimum −650 € → −5 %
    const gs = makeState({ numTeams: 1, teams: [makeTeam(0, { bankBalance: 100 })] })
    processRoundState(gs, { 0: decision(0, 0, 3) })
    const rs = gs.teams[0].roundSummary
    expect(rs.minBalance).toBe(100 - 750)
    expect(rs.zinsen).toBe(Math.round(-650 * 0.05))
    expect(rs.finalBalance).toBeGreaterThan(rs.minBalance) // revenue came in afterwards
  })
})

describe('new ship orders', () => {
  it('at most ⌈fleet / 2⌉, none in the last round', () => {
    expect(maxNewOrders(3, 1, 20)).toBe(2)
    expect(maxNewOrders(5, 1, 20)).toBe(3)
    expect(maxNewOrders(4, 19, 20)).toBe(2)
    expect(maxNewOrders(4, 20, 20)).toBe(0)
  })
  it('a round clamps the order and charges 300 € per ship', () => {
    const gs = makeState({ numTeams: 1 })
    processRoundState(gs, { 0: decision(0, 0, 3, { newShipOrders: 9 }) })
    const rs = gs.teams[0].roundSummary
    expect(rs.actualOrder).toBe(2)
    expect(rs.orderCost).toBe(600)
  })
})

describe('delivery timing', () => {
  it('ships ordered in round N are in the fleet for round N + 1', () => {
    const gs = makeState({ numTeams: 1 })
    processRoundState(gs, { 0: decision(0, 0, 3, { newShipOrders: 2 }) })
    const team = gs.teams[0]
    expect(team.fleet).toBe(5)
    expect(team.shipsInDelivery).toBe(0)
    expect(team.roundSummary.deliveredShips).toBe(2)
    expect(team.roundSummary.deployedShips).toBe(3) // round N fished with the old fleet
    expect(gs.roundDeliveries).toEqual([{ name: 'Team 1', farbe: '🔴', count: 2 }])
    // delivered ships count in the net worth at the current market price
    expect(team.netWorth).toBe(team.bankBalance + 5 * gs.marketShipPrice)
    // and can be deployed in the next round
    advanceRound(gs, false)
    processRoundState(gs, { 0: decision(0, 0, 5) })
    expect(gs.teams[0].roundSummary.deepSeaShips).toBe(5)
  })
})

describe('market price', () => {
  const teams = (n, fleet) => Array.from({ length: n }, () => ({ fleet }))
  it('without sales: −5 % above 3.75 · teams, +5 % below 2.25 · teams', () => {
    expect(nextMarketPrice(500, [], teams(4, 4))).toBe(480)  // 16 > 15
    expect(nextMarketPrice(500, [], teams(4, 3))).toBe(500)  // 12: no change
    expect(nextMarketPrice(500, [], teams(4, 2))).toBe(530)  // 8 < 9 → 525 → rounded to 10
    expect(nextMarketPrice(500, [], teams(6, 3))).toBe(500)  // 18 ≤ 22.5 (6 teams)
    expect(nextMarketPrice(500, [], teams(6, 4))).toBe(480)  // 24 > 22.5
  })
  it('with sales: 40 % old price + 60 % average price per ship', () => {
    expect(nextMarketPrice(500, [{ erfolg: true, preis: 600, ships: 1 }], teams(4, 3))).toBe(560)
    // 3-ship lot for 600 € = 200 €/ship → 0.4·500 + 0.6·200 = 320
    expect(nextMarketPrice(500, [{ erfolg: true, preis: 600, ships: 3 }], teams(4, 3))).toBe(320)
    // failed listings don't count
    expect(nextMarketPrice(500, [{ erfolg: false, ships: 1 }], teams(4, 3))).toBe(500)
  })
  it('clamped to [150 €, 1,500 €]', () => {
    expect(nextMarketPrice(150, [], teams(4, 10))).toBe(150)
    expect(nextMarketPrice(1500, [], teams(4, 1))).toBe(1500)
    expect(nextMarketPrice(1500, [{ erfolg: true, preis: 9000, ships: 1 }], [])).toBe(1500)
  })
  it('emergency trades: +50 % / −50 %, rounded to 10 €', () => {
    expect(emergencyPrices(500)).toEqual({ buy: 750, sell: 250 })
    expect(emergencyPrices(333)).toEqual({ buy: 500, sell: 170 })
  })
})

describe('collapse threshold and game end', () => {
  it('collapse = stock below 1 % of capacity', () => {
    expect(GAME_CONFIG.kollapsSchwelle).toBe(0.01)
    expect(istKollabiert(59.9, K)).toBe(true)
    expect(istKollabiert(60, K)).toBe(false)
    expect(istKollabiert(3.9, 400)).toBe(true)  // 1 % of 400 = 4
    expect(istKollabiert(4, 400)).toBe(false)
  })
  it('a collapsed fishery does not end the game early', () => {
    const gs = makeState({ numTeams: 1, stock: 3, runde: 5, maxRunden: 20 })
    const { isOver } = processRoundState(gs, { 0: decision(0, 0, 3) })
    expect(isOver).toBe(false)
    advanceRound(gs, isOver)
    expect([gs.runde, gs.phase]).toEqual([6, 'entscheidung'])
  })
  it('the game ends after the last round', () => {
    const gs = makeState({ numTeams: 1, runde: 20, maxRunden: 20 })
    const { isOver } = processRoundState(gs, { 0: decision(0, 0, 3) })
    advanceRound(gs, isOver)
    expect([isOver, gs.runde, gs.phase]).toEqual([true, 20, 'ende'])
  })
})

describe('round summary and history', () => {
  it('summary lines add up to the final balance (start = before quick trades)', () => {
    const gs = makeState({ numTeams: 1 })
    processRoundState(gs, { 0: decision(0, 0, 4, { shipsToBuy: 1, newShipOrders: 1 }) })
    const rs = gs.teams[0].roundSummary
    expect(rs.startBalance).toBe(GAME_CONFIG.startGuthaben)
    expect(rs.quickBuyCost).toBe(750)
    const sum = rs.startBalance + rs.auctionSaleIncome - rs.auctionBuyCost + rs.quickSellIncome - rs.quickBuyCost
      - rs.opCosts + rs.fishRevenue + rs.zinsen - rs.orderCost
    expect(sum).toBe(rs.finalBalance)
    // interest is still based on the balance AFTER the quick trade
    expect(rs.minBalance).toBe(GAME_CONFIG.startGuthaben - 750 - rs.opCosts)
  })
  it('history entries are keyed by slot index, not by team name', () => {
    const gs = makeState({ numTeams: 2, teams: [makeTeam(0, { name: 'Same' }), makeTeam(1, { name: 'Same' })] })
    processRoundState(gs, { 0: decision(0, 0, 3), 1: decision(3, 0, 0) })
    const v = gs.verlauf[0]
    expect(v[nwKey(0)]).not.toBe(v[nwKey(1)])
    expect(v[rsKey(0)].deepSeaShips).toBe(3)
    expect(v[rsKey(1)].harborShips).toBe(3)
    expect(v.Same).toBeUndefined()
  })
  it('settleListing: winning bid is the price of the whole lot', () => {
    const gs = makeState({ numTeams: 2 })
    const listing = { id: 'l1', status: 'open', sellerSlot: 0, ships: 2, askingPrice: 400, topBid: 600, topBidderSlot: 1 }
    settleListing(gs, listing)
    expect(listing.status).toBe('sold')
    expect(gs.teams[0].bankBalance).toBe(5600)
    expect(gs.teams[1].bankBalance).toBe(4400)
    expect(gs.teams[1].fleet).toBe(5)
  })
})

describe('ranking (ties share a rank)', () => {
  it('1, 1, 3, 3, 5, 6', () => {
    const t = [9, 9, 5, 5, 3, 1].map(netWorth => ({ netWorth }))
    expect(t.map(x => rankOf(x, t))).toEqual([1, 1, 3, 3, 5, 6])
  })
})
