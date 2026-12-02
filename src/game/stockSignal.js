// The stock signal a team gets in 'Original (hidden stock)' mode: its own catch
// per ship in past rounds (src/game/visibility.js). Used by the game screen
// (hints), the end screen (true stock vs. what teams could see) and the AI
// (src/game/aiView.js), so all three read the signal the same way.
import { MAX_CATCH_PER_SHIP } from './constants.js'

// Catch per fishing ship of one round summary, per zone and in total.
// null for a zone without ships; null overall if no ship went fishing.
export function catchPerShip(rs) {
  if (!rs) return null
  const coastal = rs.coastalShips > 0 ? rs.coastalFang / rs.coastalShips : null
  const deep    = rs.deepSeaShips > 0 ? rs.deepSeaFang / rs.deepSeaShips : null
  const ships   = (rs.coastalShips || 0) + (rs.deepSeaShips || 0)
  if (ships === 0) return null
  return { coastal, deep, total: rs.fang / ships }
}

// Fish stock implied by a round's own catch, assuming average weather (1.0):
// catch = ships · max per ship · √(stock / capacity) · weather, so
// stock ≈ (catch / (ships · max per ship))² · capacity. Noisy by design: the
// weather (±10 %) is unknown to the team, which makes the estimate ±~20 %.
// null if no ship went fishing.
export function impliedStock(rs, maxFish) {
  if (!rs) return null
  const maxCatch = (rs.coastalShips || 0) * MAX_CATCH_PER_SHIP.coastal
                 + (rs.deepSeaShips || 0) * MAX_CATCH_PER_SHIP.deep
  if (maxCatch <= 0) return null
  const ratio = (rs.fang || 0) / maxCatch
  return Math.min(maxFish, ratio * ratio * maxFish)
}
