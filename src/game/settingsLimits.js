// Allowed values of the room settings a host can set (create-room with the
// Instructor Settings, update-settings in the lobby). One table for both
// sides: server/validation.js validates against it, src/pages/AdminPage.jsx
// uses the same ranges for its inputs. The defaults (GAME_CONFIG,
// server/rooms.js createDefaultSettings) all lie inside these ranges.

export const ROUND_OPTIONS = [10, 15, 20]
export const AI_DIFFICULTIES = ['easy', 'hard']

// Numeric settings: key → [min, max, integer]
export const NUMERIC_LIMITS = {
  numTeams:          [2, 6, true],
  startingFleet:     [1, 10, true],
  startingBalance:   [500, 50000, false],
  fishPrice:         [1, 200, false],
  newShipPrice:      [50, 2000, false],
  auctionPrice:      [0, 1e6, false],    // not in the Instructor Settings (lobby/API only, as before)
  interestRate:      [0, 0.2, false],
  maxFishPopulation: [1000, 20000, false],
  startingFish:      [100, 20000, false], // and ≤ maxFishPopulation (capped by the server)
  reproductionRate:  [0.01, 0.3, false],
}

// Operating cost per ship and round, each zone
export const OPERATING_COST_LIMITS = [0, 500, false]
export const OPERATING_COST_ZONES = ['harbor', 'coastal', 'deepSea']

// Instructor Settings inputs (src/pages/AdminPage.jsx): the allowed range as
// text and why a typed value is refused, shown next to the input.
// Allowed range of a number input, as text: "1–200 €/fish"
const fmt = n => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
export const rangeText = (min, max, unit = '') => `${fmt(min)}\u2013${fmt(max)}${unit ? `\u00a0${unit}` : ''}`

// Why a typed value is not accepted (null: valid)
export function numInputError(text, { min, max, integer, unit = '' }) {
  const t = String(text).trim()
  if (t === '') return 'Enter a value.'
  const v = Number(t)
  if (!Number.isFinite(v)) return 'Enter a number.'
  if (integer && !Number.isInteger(v)) return 'Whole numbers only.'
  if (v < min || v > max) return `Allowed: ${rangeText(min, max, unit)}.`
  return null
}
