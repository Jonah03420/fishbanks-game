// Display helpers: singular/plural of ship counts, lot prices.
import { describe, it, expect } from 'vitest'
import { shipCount, shipsLabel, lotPrice, lotLabel } from '../src/game/listingFormat.js'
import { niceTicks, axisNumber } from '../src/components/game/chartTheme.js'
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

describe('niceTicks / axisNumber (chart axes)', () => {
  it('steps of 1, 2, 2.5 or 5 × 10^n from zero', () => {
    expect(niceTicks([0, 1400]).ticks).toEqual([0, 500, 1000, 1500])
    expect(niceTicks([120, 1180]).ticks).toEqual([0, 500, 1000, 1500])
    expect(niceTicks([0, 19.3]).ticks).toEqual([0, 5, 10, 15, 20])
    expect(niceTicks([3, 9800]).ticks).toEqual([0, 2500, 5000, 7500, 10000])
  })
  it('negative values, fixed ends, no zero', () => {
    expect(niceTicks([-300, 450]).ticks).toEqual([-400, -200, 0, 200, 400, 600])
    expect(niceTicks([-1200, 1300]).ticks).toEqual([-2000, -1000, 0, 1000, 2000])
    expect(niceTicks([], { min: 0, max: 6000 })).toEqual({ domain: [0, 6000], ticks: [0, 2000, 4000, 6000] })
    expect(niceTicks([], { min: 0, max: 5500 }).ticks).toEqual([0, 2000, 4000, 5500])
    expect(niceTicks([280, 340], { zero: false }).ticks).toEqual([280, 300, 320, 340])
    expect(niceTicks([300, 300], { zero: false }).ticks).toEqual([260, 280, 300, 320, 340])
  })
  it('no fractional steps for counts and euros; nothing for empty data breaks', () => {
    expect(niceTicks([0, 2]).ticks).toEqual([0, 1, 2])
    expect(niceTicks([]).ticks).toEqual([0, 1])
    expect(niceTicks([0, 0]).ticks).toEqual([0, 1])
  })
  it('labels: full numbers, no "1.05k"', () => {
    expect(axisNumber(1050)).toBe((1050).toLocaleString())
    expect(axisNumber(-1500)).toBe(`−${(1500).toLocaleString()}`)
    expect(axisNumber(0)).toBe('0')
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
