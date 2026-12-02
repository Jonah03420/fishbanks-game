// Display helpers: singular/plural of ship counts, lot prices.
import { describe, it, expect } from 'vitest'
import { shipCount, shipsLabel, lotPrice, lotLabel } from '../src/game/listingFormat.js'

describe('shipCount', () => {
  it('uses the singular only for exactly one ship', () => {
    expect(shipCount(0)).toBe('0 ships')
    expect(shipCount(1)).toBe('1 ship')
    expect(shipCount(2)).toBe('2 ships')
    expect(shipCount(1, 'new')).toBe('1 new ship')
    expect(shipCount(3, 'new')).toBe('3 new ships')
  })
  it('lot labels: at least one ship, total and per-ship price', () => {
    expect(shipsLabel(undefined)).toBe('1 ship')
    expect(shipsLabel(3)).toBe('3 ships')
    expect(lotPrice(1, 600)).toBe(`${(600).toLocaleString()} €`)
    expect(lotLabel(3, 600)).toBe(`3 ships · ${(600).toLocaleString()} € total · ${(200).toLocaleString()} €/ship`)
  })
})
