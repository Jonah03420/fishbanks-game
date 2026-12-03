// Display helpers: singular/plural of ship counts, lot prices.
import { describe, it, expect } from 'vitest'
import { shipCount, shipsLabel, lotPrice, lotLabel } from '../src/game/listingFormat.js'
import { compactTick } from '../src/components/game/chartTheme.js'
import { signed, cost } from '../src/lib/format.js'

const N = '\u00a0' // no-break space between number and unit

describe('shipCount', () => {
  it('uses the singular only for exactly one ship', () => {
    expect(shipCount(0)).toBe(`0${N}ships`)
    expect(shipCount(1)).toBe(`1${N}ship`)
    expect(shipCount(2)).toBe(`2${N}ships`)
    expect(shipCount(1, 'new')).toBe(`1${N}new${N}ship`)
    expect(shipCount(3, 'new')).toBe(`3${N}new${N}ships`)
  })
  it('lot labels: at least one ship, total and per-ship price', () => {
    expect(shipsLabel(undefined)).toBe(`1${N}ship`)
    expect(shipsLabel(3)).toBe(`3${N}ships`)
    expect(lotPrice(1, 600)).toBe(`${(600).toLocaleString()}${N}€`)
    expect(lotLabel(3, 600)).toBe(`3${N}ships · ${(600).toLocaleString()}${N}€ total · ${(200).toLocaleString()}${N}€/ship`)
  })
})

describe('compactTick (chart axes)', () => {
  it('neighbouring ticks read differently (was "1k, 1k, 1k, 0k")', () => {
    const ticks = [0, 250, 500, 750, 1000, 1250, 1500].map(compactTick)
    expect(ticks).toEqual(['0', '250', '500', '750', '1k', '1.25k', '1.5k'])
    expect(new Set(ticks).size).toBe(ticks.length)
  })
  it('negative values and thousands', () => {
    expect(compactTick(-1500)).toBe('−1.5k')
    expect(compactTick(12000)).toBe('12k')
  })
})

describe('signed / cost (zero without sign)', () => {
  it('sign only for non-zero values', () => {
    expect(signed(1234, '€')).toBe(`+${(1234).toLocaleString()}${N}€`)
    expect(signed(-1234, '€')).toBe(`−${(1234).toLocaleString()}${N}€`)
    expect(signed(0, '€')).toBe(`0${N}€`)
    expect(signed(-0, '€')).toBe(`0${N}€`)
    expect(signed(5)).toBe('+5')
  })
  it('values that round to zero have no sign', () => {
    expect(signed(-0.04, '€', 1)).toBe(`0.0${N}€`)
    expect(signed(0.04, '€', 1)).toBe(`0.0${N}€`)
    expect(signed(62.56, '€', 1)).toBe(`+62.6${N}€`)
  })
  it('costs: minus for amounts, plain zero', () => {
    expect(cost(750, '€')).toBe(`−750${N}€`)
    expect(cost(0, '€')).toBe(`0${N}€`)
  })
})
