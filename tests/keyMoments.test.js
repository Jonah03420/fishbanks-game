// End-screen stock trend key moment (src/game/keyMoments.js): "Stock remained
// stable" only with a sustainable final stock, else the net change.
import { describe, it, expect } from 'vitest'
import { stockTrend, lowestStock } from '../src/game/keyMoments.js'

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
