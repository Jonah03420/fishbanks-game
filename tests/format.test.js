// Display helpers: singular/plural of ship counts, lot prices.
import { describe, it, expect } from 'vitest'
import { shipCount, shipsLabel, lotPrice, lotLabel } from '../src/game/listingFormat.js'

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
