// Server configuration (environment) and fixed constants.
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export const PORT = process.env.PORT || 3002
// Developer tools (dev-fast-forward). Only with DEV_TOOLS=1 and never in
// production (Render sets NODE_ENV=production, see render.yaml).
export const DEV_TOOLS = process.env.DEV_TOOLS === '1' && process.env.NODE_ENV !== 'production'
export const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173'
export const IS_PRODUCTION = process.env.NODE_ENV === 'production'

// Auction countdown: restarts with every bid. The server is authoritative: it
// sends the absolute end time (listing.timerEndsAt) together with its own clock
// (serverNow) so clients can correct for a skewed local clock.
export const AUCTION_TIMER_MS = 20000

// AI bids per listing are capped so AI can't keep an auction open forever —
// humans always get the final word.
export const AI_BID_CAP_PER_LISTING = 3

export const SLOT_COLORS = ['red', 'yellow', 'green', 'blue', 'purple', 'orange']

export const SLOT_COLOR_EMOJI = {
  red: '🔴', yellow: '🟡', green: '🟢',
  blue: '🔵', purple: '🟣', orange: '🟠'
}

export const AI_NAMES = [
  'Captain AI', 'Fleet Admiral', 'Sea Bot', 'Ocean AI',
  'Wave Runner', 'Deep Diver'
]

export const MAX_NAME_LENGTH = 20

// Room cleanup (rooms.js)
export const CLEANUP_INTERVAL_MS = 5 * 60 * 1000
export const LOBBY_IDLE_MS = 10 * 60 * 1000      // lobby without players
export const GAME_IDLE_MS = 15 * 60 * 1000       // paused game nobody rejoined
export const ENDED_KEEP_MS = 30 * 60 * 1000      // ended game: results stay reloadable (rejoin-room)
export const MAX_IDLE_MS = 60 * 60 * 1000        // any room
