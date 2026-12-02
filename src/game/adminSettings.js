// Instructor Settings (src/pages/AdminPage.jsx), stored in this browser
// (localStorage). Since step 3c they are applied to the game: LobbyPage.jsx
// sends them with create-room (toRoomSettings below), and saving them in the
// waiting room updates that room. The server validates every value
// (server/validation.js against src/game/settingsLimits.js).
// The defaults are exactly the server defaults (GAME_CONFIG), so a host who
// never opens the page plays with the standard parameters.
const STORAGE_KEY = 'fishbanks_admin'

export const ADMIN_DEFAULTS = {
  numTeams: 4,
  startBoote: 3,
  maxRunden: 20,
  fishPrice: 20,
  newShipPrice: 300,
  interestRate: 0.02,
  harborCost: 50,
  coastalCost: 150,
  deepSeaCost: 250,
  startingCapital: 5000,
  maxFishPopulation: 6000,
  startingFishStock: 4000,
  fishReproductionRate: 0.05,
  schwierigkeitsgrad: 'leicht',
  aiDifficulties: [null, 'easy', 'easy', 'easy'],
  aiPersonalities: ['gierig', 'gierig', 'gierig', 'gierig'],
  // Information mode (src/game/visibility.js): 'full' | 'hidden'
  infoMode: 'full',
}

// Settings stored before step 3c had two display switches instead of
// infoMode; hiding either of them meant the hidden-information game.
function migrate(parsed) {
  if (parsed.infoMode === undefined && (parsed.showFishStock === false || parsed.showOtherCatches === false)) {
    return { ...parsed, infoMode: 'hidden' }
  }
  return parsed
}

// Admin settings → room settings of create-room / update-settings (server keys).
// AI personalities and per-slot difficulties are not sent: the server has no
// such behaviour (yet).
export function toRoomSettings(a) {
  return {
    numTeams: a.numTeams,
    maxRounds: a.maxRunden,
    aiDifficulty: a.schwierigkeitsgrad === 'schwer' ? 'hard' : 'easy',
    infoMode: a.infoMode,
    startingFleet: a.startBoote,
    startingBalance: a.startingCapital,
    fishPrice: a.fishPrice,
    newShipPrice: a.newShipPrice,
    interestRate: a.interestRate,
    maxFishPopulation: a.maxFishPopulation,
    startingFish: Math.min(a.startingFishStock, a.maxFishPopulation),
    reproductionRate: a.fishReproductionRate,
    operatingCosts: { harbor: a.harborCost, coastal: a.coastalCost, deepSea: a.deepSeaCost },
  }
}

// Room settings (room.settings from the server) → admin settings: the
// Instructor Settings opened from the waiting room start from the values the
// room already has (lobby choices), not from this device's stored ones.
// Keys the room doesn't send (e.g. startingFish in the hidden mode) keep the
// value of `base`. The inverse of toRoomSettings.
export function fromRoomSettings(r, base = getAdminSettings()) {
  if (!r) return base
  const pick = (v, d) => (v ?? d)
  return {
    ...base,
    numTeams: pick(r.numTeams, base.numTeams),
    maxRunden: pick(r.maxRounds, base.maxRunden),
    schwierigkeitsgrad: r.aiDifficulty ? (r.aiDifficulty === 'hard' ? 'schwer' : 'leicht') : base.schwierigkeitsgrad,
    infoMode: pick(r.infoMode, base.infoMode),
    startBoote: pick(r.startingFleet, base.startBoote),
    startingCapital: pick(r.startingBalance, base.startingCapital),
    fishPrice: pick(r.fishPrice, base.fishPrice),
    newShipPrice: pick(r.newShipPrice, base.newShipPrice),
    interestRate: pick(r.interestRate, base.interestRate),
    maxFishPopulation: pick(r.maxFishPopulation, base.maxFishPopulation),
    startingFishStock: pick(r.startingFish, base.startingFishStock),
    fishReproductionRate: pick(r.reproductionRate, base.fishReproductionRate),
    harborCost: pick(r.operatingCosts?.harbor, base.harborCost),
    coastalCost: pick(r.operatingCosts?.coastal, base.coastalCost),
    deepSeaCost: pick(r.operatingCosts?.deepSea, base.deepSeaCost),
  }
}

export function getAdminSettings() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (!stored) return { ...ADMIN_DEFAULTS, aiDifficulties: [...ADMIN_DEFAULTS.aiDifficulties] }
    const parsed = migrate(JSON.parse(stored))
    // keep only known keys (drops the old display switches)
    const known = Object.fromEntries(Object.entries(parsed).filter(([k]) => k in ADMIN_DEFAULTS))
    return {
      ...ADMIN_DEFAULTS,
      ...known,
      aiDifficulties: ADMIN_DEFAULTS.aiDifficulties.map((d, i) =>
        parsed.aiDifficulties?.[i] ?? d
      ),
      aiPersonalities: ADMIN_DEFAULTS.aiPersonalities.map((d, i) =>
        parsed.aiPersonalities?.[i] ?? d
      ),
    }
  } catch {
    return { ...ADMIN_DEFAULTS, aiDifficulties: [...ADMIN_DEFAULTS.aiDifficulties] }
  }
}

export function saveAdminSettings(settings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
}

export function resetAdminSettings() {
  localStorage.removeItem(STORAGE_KEY)
}

export function hasNonDefaultSettings() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (!stored) return false
    const s = migrate(JSON.parse(stored))
    const d = ADMIN_DEFAULTS
    for (const key of Object.keys(d)) {
      if (!(key in s)) continue
      if (key === 'aiDifficulties') {
        if (s[key]?.some((v, i) => v !== d[key][i])) return true
        continue
      }
      if (s[key] !== d[key]) return true
    }
    return false
  } catch {
    return false
  }
}
