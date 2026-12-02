// Sustainability score bands of the end screen (src/game/sustainability.js)
import { describe, it, expect } from 'vitest'
import { sustainabilityScore, sustainabilityBand, BAND_LABEL } from '../src/game/sustainability.js'

describe('sustainability score', () => {
  it('is the remaining stock in % of the capacity', () => {
    expect(sustainabilityScore(1261, 6000)).toBe(21)
    expect(sustainabilityScore(-5, 6000)).toBe(0)
  })
  it('bands unchanged: > 60, > 40, > 20, else collapsed', () => {
    expect([61, 60, 41, 40, 21, 20, 0].map(sustainabilityBand))
      .toEqual(['sustainable', 'atRisk', 'atRisk', 'unsustainable', 'unsustainable', 'collapsed', 'collapsed'])
    expect(BAND_LABEL[sustainabilityBand(21)]).toBe('Unsustainable')
  })
})
