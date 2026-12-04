// End-screen stock trend key moment (src/game/keyMoments.js): "Stock remained
// stable" only with a sustainable final stock, else the net change.
import { describe, it, expect } from 'vitest'
import { stockTrend } from '../src/game/keyMoments.js'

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
    expect(stockTrend(history(100), -5, 'collapsed')).toEqual({ kind: 'decline', delta: -100, rounds: 1 })
  })
})
