// Validation of client input (names, room codes, settings, decisions).
import { AI_NAMES, MAX_NAME_LENGTH } from './config.js'
import { INFO_MODES } from '../src/game/visibility.js'
import {
  ROUND_OPTIONS, AI_DIFFICULTIES, NUMERIC_LIMITS, OPERATING_COST_LIMITS, OPERATING_COST_ZONES,
} from '../src/game/settingsLimits.js'

export function normalizeRoomCode(roomCode) {
  return typeof roomCode === 'string' ? roomCode.toUpperCase() : ''
}

// Returns a finite number within [min, max] (integer if int=true), else undefined.
export function numberInRange(value, min, max, int = false) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  if (int && !Number.isInteger(value)) return undefined
  if (value < min || value > max) return undefined
  return value
}

export function validatePlayerName(name) {
  return typeof name === 'string' && name.trim().length >= 1 && name.trim().length <= MAX_NAME_LENGTH
}

// Team names must be unique (case-insensitive) so players can tell the teams
// apart. Since step 3b-1 the history (verlauf) is keyed by slot index, not by
// name; the fixed keys and the '<name>_rs' rule below are kept anyway so the
// naming behaviour in the lobby stays unchanged.
const RESERVED_TEAM_NAMES = [
  'runde', 'fischbestand', 'gesamtFang', 'wetterfaktor', 'wachstum', 'marketShipPrice',
  '__proto__', 'constructor', 'prototype',
]

// Returns `desired` or, if taken (case-insensitive), "desired 2", "desired 3", …
export function uniqueTeamName(desired, otherNames) {
  const taken = new Set()
  for (const n of [...otherNames, ...AI_NAMES, ...RESERVED_TEAM_NAMES]) {
    taken.add(n.toLowerCase())
    taken.add(`${n.toLowerCase()}_rs`)
  }
  const isFree = n => !taken.has(n.toLowerCase()) && !taken.has(`${n.toLowerCase()}_rs`)
  if (isFree(desired)) return desired
  for (let k = 2; ; k++) {
    const suffix = ` ${k}`
    const candidate = desired.slice(0, MAX_NAME_LENGTH - suffix.length).trimEnd() + suffix
    if (isFree(candidate)) return candidate
  }
}

export function validateRoomCode(code) {
  return typeof code === 'string' && /^[A-Z]{4}$/.test(code)
}

// Room settings from a client (create-room: the host's Instructor Settings;
// update-settings: a change in the lobby). Returns only the valid keys, every
// value checked against src/game/settingsLimits.js; anything else is dropped
// (the room keeps its current value / the default).
export function validateSettings(s) {
  if (!s || typeof s !== 'object') return {}
  const out = {}
  if (ROUND_OPTIONS.includes(s.maxRounds)) out.maxRounds = s.maxRounds
  if (AI_DIFFICULTIES.includes(s.aiDifficulty)) out.aiDifficulty = s.aiDifficulty
  if (INFO_MODES.includes(s.infoMode)) out.infoMode = s.infoMode
  for (const [key, [min, max, int]] of Object.entries(NUMERIC_LIMITS)) {
    const v = numberInRange(s[key], min, max, int)
    if (v !== undefined) out[key] = v
  }
  if (s.operatingCosts && typeof s.operatingCosts === 'object') {
    const [min, max, int] = OPERATING_COST_LIMITS
    const costs = {}
    for (const zone of OPERATING_COST_ZONES) {
      const v = numberInRange(s.operatingCosts[zone], min, max, int)
      if (v !== undefined) costs[zone] = v
    }
    if (Object.keys(costs).length > 0) out.operatingCosts = costs
  }
  return out
}

// The starting stock can't exceed the capacity: capped (as in the
// Instructor Settings page). Modifies and returns the room's settings.
export function capStartingFish(settings) {
  settings.startingFish = Math.min(settings.startingFish, settings.maxFishPopulation)
  return settings
}

// Round decision from a client: non-negative integers, anything else → 0.
// (Allocation vs. fleet and the trade limits are checked by the round rules.)
export function sanitizeDecision(decision) {
  return {
    harborShips:   Math.max(0, parseInt(decision?.harborShips)   || 0),
    coastalShips:  Math.max(0, parseInt(decision?.coastalShips)  || 0),
    deepSeaShips:  Math.max(0, parseInt(decision?.deepSeaShips)  || 0),
    shipsToBuy:    Math.max(0, parseInt(decision?.shipsToBuy)    || 0),
    shipsToSell:   Math.max(0, parseInt(decision?.shipsToSell)   || 0),
    newShipOrders: Math.max(0, parseInt(decision?.newShipOrders) || 0),
  }
}
