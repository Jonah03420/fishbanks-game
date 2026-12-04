// End-screen stock trend key moment (src/game/keyMoments.js): "Stock remained
// stable" only with a sustainable final stock, else the net change.
import { describe, it, expect } from 'vitest'
import { stockTrend, lowestStock, largestDecline, historyChartData } from '../src/game/keyMoments.js'

const history = (...stocks) => stocks.map((fischbestand, i) => ({ runde: i + 1, fischbestand }))

describe('stockTrend', () => {
  it('stable only when the final band is sustainable', () => {
    expect(stockTrend(history(4000, 4050, 4100), 4120, 'sustainable')).toEqual({ kind: 'stable', delta: 120, rounds: 3 })
  })
  it('a slow decline to "at risk" is reported as a decline (was: "remained stable")', () => {
    const v = history(4000, 3900, 3790, 3680, 3570, 3460, 3350, 3240, 3130, 3020)
    expect(stockTrend(v, 2913, 'atRisk')).toEqual({ kind: 'decline', delta: -1087, rounds: 10 })
    expect(stockTrend(v, 2913, 'unsustainable').kind).toBe('decline')
  })
  it('growth or no change below the sustainable band', () => {
    expect(stockTrend(history(2000, 2100), 2200, 'unsustainable')).toEqual({ kind: 'growth', delta: 200, rounds: 2 })
    expect(stockTrend(history(2000, 2000), 2000, 'unsustainable')).toEqual({ kind: 'growth', delta: 0, rounds: 2 })
  })
  it('empty history and negative stock values do not break it', () => {
    expect(stockTrend([], 4000, 'sustainable')).toEqual({ kind: 'stable', delta: 0, rounds: 0 })
    expect(stockTrend(history(100), -5, 'critical')).toEqual({ kind: 'decline', delta: -100, rounds: 1 })
  })
})

// verlauf holds the stock BEFORE each round; the stock after round N is the
// next entry or, after the last round, the final stock
describe('lowestStock', () => {
  it('final stock lower than every earlier value → it is the lowest (after the last round)', () => {
    const v = history(4000, 3800, 3600, 3500, 3450, 3420, 3400, 3380, 3360, 3341)
    expect(lowestStock(v, 3306)).toEqual({ runde: 10, wert: 3306 }) // was: round 10, 3,341
  })
  it('a low in the middle: labelled with the round after which the stock was that low', () => {
    // stock before round 3 = after round 2
    expect(lowestStock(history(4000, 3000, 2500, 2800), 3100)).toEqual({ runde: 2, wert: 2500 })
  })
  it('the starting stock before round 1 is not a round result', () => {
    expect(lowestStock(history(2000, 2200), 2400)).toEqual({ runde: 1, wert: 2200 })
  })
  it('earliest round on a tie; no rounds → null; never below 0', () => {
    expect(lowestStock(history(4000, 3000, 3000), 3500)).toEqual({ runde: 1, wert: 3000 })
    expect(lowestStock([], 4000)).toBeNull()
    expect(lowestStock(undefined, 4000)).toBeNull()
    expect(lowestStock(history(100), -5)).toEqual({ runde: 1, wert: 0 })
  })
})

// The drop of round N = stock before round N − stock after it (the next entry
// or, after the last round, the final stock)
describe('largestDecline', () => {
  it('biggest drop in the last round (before → final stock) is found', () => {
    // was: never seen, the last drop has no later before-round value
    expect(largestDecline(history(4000, 3900, 3800), 3000)).toEqual({ runde: 3, delta: 800 })
  })
  it('a drop in the middle is labelled with the round in which it happened', () => {
    // before round 2: 3,900, after round 2 (= before round 3): 3,200
    // was: "Round 3", the round after the drop
    expect(largestDecline(history(4000, 3900, 3200, 3150), 3100)).toEqual({ runde: 2, delta: 700 })
  })
  it('tie → the earliest round', () => {
    expect(largestDecline(history(4000, 3500, 3500, 3000), 3000)).toEqual({ runde: 1, delta: 500 })
  })
  it('no decline → null (key moment not shown)', () => {
    expect(largestDecline(history(2000, 2100, 2200), 2300)).toBeNull()
    expect(largestDecline(history(2000, 2000), 2000)).toBeNull()
    expect(largestDecline([], 4000)).toBeNull()
    expect(largestDecline(undefined, 4000)).toBeNull()
  })
  it('a negative final stock counts as 0', () => {
    expect(largestDecline(history(100), -5)).toEqual({ runde: 1, delta: 100 })
  })
})

// History chart: x = N holds the stock AND the net worth after round N
describe('historyChartData', () => {
  it('start point, then the stock after each round next to that round\'s net worth', () => {
    const v = [
      { runde: 1, fischbestand: 4000, nw_0: 1100 },
      { runde: 2, fischbestand: 3800, nw_0: 1250 },
    ]
    expect(historyChartData(v, 3500)).toEqual([
      { runde: 0, fischbestand: 4000 },
      { runde: 1, fischbestand: 3800, nw_0: 1100 },
      { runde: 2, fischbestand: 3500, nw_0: 1250 },
    ])
  })
  it('no rounds → no rows', () => {
    expect(historyChartData([], 4000)).toEqual([])
  })
})
