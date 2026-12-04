// Sustainability score bands of the end screen (src/game/sustainability.js)
import { describe, it, expect } from 'vitest'
import { sustainabilityScore, sustainabilityBand, BAND_LABEL, LEVEL_LABEL, finalStockRating } from '../src/game/sustainability.js'

describe('sustainability score', () => {
  it('is the remaining stock in % of the capacity', () => {
    expect(sustainabilityScore(1261, 6000)).toBe(21)
    expect(sustainabilityScore(-5, 6000)).toBe(0)
  })
  it('thresholds unchanged: > 60, > 40, > 20, else critical (was: "collapsed")', () => {
    expect([61, 60, 41, 40, 21, 20, 0].map(sustainabilityBand))
      .toEqual(['sustainable', 'atRisk', 'atRisk', 'unsustainable', 'unsustainable', 'critical', 'critical'])
    expect(BAND_LABEL[sustainabilityBand(20)]).toBe('Critical')
    expect(Object.values(BAND_LABEL)).not.toContain('Collapsed')
    expect(BAND_LABEL[sustainabilityBand(21)]).toBe('Unsustainable')
  })
})

describe('finalStockRating (one rating for the whole end screen)', () => {
  it('status label = the band\'s own label', () => {
    expect(finalStockRating(3261, 6000)).toEqual({ score: 54, band: 'atRisk', collapsed: false, level: 'atRisk', label: 'At Risk', status: 'at risk' })
    expect(finalStockRating(3700, 6000).status).toBe('sustained')
    expect(finalStockRating(1261, 6000).status).toBe('unsustainable')
    expect(finalStockRating(900, 6000)).toEqual({ score: 15, band: 'critical', collapsed: false, level: 'critical', label: 'Critical', status: 'critical' })
  })
  it('collapsed = the game\'s collapse (below 1 % of capacity)', () => {
    expect(finalStockRating(59, 6000).collapsed).toBe(true)
    expect(finalStockRating(50, 6000)).toEqual({ score: 1, band: 'critical', collapsed: true, level: 'collapsed', label: LEVEL_LABEL.collapsed, status: 'collapsed' })
    expect(finalStockRating(60, 6000).collapsed).toBe(false)
  })
})
