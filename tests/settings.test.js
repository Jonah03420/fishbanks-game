// Instructor Settings → room settings (step 3c item 3): the client mapping
// (src/game/adminSettings.js) and the server validation (server/validation.js).
import { describe, it, expect } from 'vitest'
import { ADMIN_DEFAULTS, toRoomSettings, fromRoomSettings } from '../src/game/adminSettings.js'
import { validateSettings, capStartingFish } from '../server/validation.js'
import { createDefaultSettings } from '../server/rooms.js'
import { NUMERIC_LIMITS, OPERATING_COST_LIMITS, numInputError, rangeText } from '../src/game/settingsLimits.js'

describe('Instructor Settings defaults', () => {
  it('untouched settings give exactly the server defaults', () => {
    const fromAdmin = capStartingFish(createDefaultSettings(validateSettings(toRoomSettings(ADMIN_DEFAULTS))))
    expect(fromAdmin).toEqual(createDefaultSettings({}))
    expect(createDefaultSettings({}).infoMode).toBe('full')
  })
  it('every default lies inside the allowed ranges', () => {
    const d = createDefaultSettings({})
    for (const [key, [min, max]] of Object.entries(NUMERIC_LIMITS)) {
      expect(d[key], key).toBeGreaterThanOrEqual(min)
      expect(d[key], key).toBeLessThanOrEqual(max)
    }
    for (const v of Object.values(d.operatingCosts)) {
      expect(v).toBeGreaterThanOrEqual(OPERATING_COST_LIMITS[0])
      expect(v).toBeLessThanOrEqual(OPERATING_COST_LIMITS[1])
    }
  })
})

describe('validateSettings (server)', () => {
  it('accepts every Instructor Setting in range', () => {
    const s = {
      numTeams: 3, maxRounds: 15, aiDifficulty: 'hard', infoMode: 'hidden', startingFleet: 5,
      startingBalance: 8000, fishPrice: 25, newShipPrice: 400, interestRate: 0.03,
      maxFishPopulation: 8000, startingFish: 5000, reproductionRate: 0.08,
      operatingCosts: { harbor: 40, coastal: 140, deepSea: 240 },
    }
    expect(validateSettings(s)).toEqual(s)
  })
  it('drops invalid values (type, range, integer, unknown keys)', () => {
    const out = validateSettings({
      numTeams: 7, maxRounds: 12, aiDifficulty: 'insane', infoMode: 'partial', startingFleet: 2.5,
      startingBalance: -1, fishPrice: '20', newShipPrice: Infinity, interestRate: 0.5,
      maxFishPopulation: 1e9, startingFish: NaN, reproductionRate: 2, __proto__: { x: 1 }, hack: true,
      operatingCosts: { harbor: -5, coastal: 1e6, deepSea: 'x' },
    })
    expect(out).toEqual({})
  })
  it('keeps the valid keys of a mixed input', () => {
    expect(validateSettings({ fishPrice: 30, newShipPrice: -1, operatingCosts: { coastal: 100, deepSea: 9999 } }))
      .toEqual({ fishPrice: 30, operatingCosts: { coastal: 100 } })
  })
  it('caps the starting stock at the capacity', () => {
    const s = capStartingFish(createDefaultSettings(validateSettings({ maxFishPopulation: 2000 })))
    expect(s.startingFish).toBe(2000)
  })
  it('ignores non-objects', () => {
    expect(validateSettings(null)).toEqual({})
    expect(validateSettings('x')).toEqual({})
  })
})

describe('fromRoomSettings (Instructor Settings opened in the waiting room)', () => {
  it('keeps the lobby choices: saving unchanged sends the room settings back', () => {
    const room = createDefaultSettings({ numTeams: 6, maxRounds: 10, aiDifficulty: 'hard', infoMode: 'hidden', startingBalance: 8000, startingFleet: 5 })
    const admin = fromRoomSettings(room, ADMIN_DEFAULTS)
    expect(admin.numTeams).toBe(6)
    expect(admin.maxRunden).toBe(10)
    const back = capStartingFish(createDefaultSettings(validateSettings(toRoomSettings(admin))))
    expect(back).toEqual(room)
  })
  it('values the room hides (startingFish in hidden mode) come from the base', () => {
    const admin = fromRoomSettings({ ...createDefaultSettings({}), startingFish: null }, { ...ADMIN_DEFAULTS, startingFishStock: 3000 })
    expect(admin.startingFishStock).toBe(3000)
  })
})

describe('Instructor Settings inputs: allowed range and inline message', () => {
  const fish = { min: 1, max: 200, integer: true, unit: '€/fish' }
  it('accepts values inside the range', () => {
    expect(numInputError('1', fish)).toBeNull()
    expect(numInputError('200', fish)).toBeNull()
    expect(numInputError('2.5', { min: 0, max: 20, integer: false, unit: '%' })).toBeNull()
  })
  it('explains why a value is refused', () => {
    expect(numInputError('500', fish)).toBe('Allowed: 1–200 €/fish.')
    expect(numInputError('0', fish)).toBe('Allowed: 1–200 €/fish.')
    expect(numInputError('', fish)).toBe('Enter a value.')
    expect(numInputError('abc', fish)).toBe('Enter a number.')
    expect(numInputError('2.5', fish)).toBe('Whole numbers only.')
  })
  it('formats the range with thousands separators', () => {
    expect(rangeText(500, 50000, '€')).toBe('500–50,000 €')
    expect(rangeText(1, 10)).toBe('1–10')
  })
})
