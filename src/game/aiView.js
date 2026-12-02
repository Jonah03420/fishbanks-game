// What an AI team decides on. AI teams get exactly the information of a human
// team: teamView() (src/game/visibility.js) of their own slot.
//
// In the 'Original (hidden stock)' mode that view has no fish stock. The AI
// functions in fishLogic.js still need a stock (density, trend), so they get
// the team's OWN estimate instead: for every past round, the stock implied by
// its own catch per ship (stockSignal.js impliedStock, average weather
// assumed). A round without fishing ships carries the last estimate forward.
// Before its first catch a team has no signal at all; it then assumes an
// untouched fishery (stock = capacity), like a human team that has seen
// nothing yet.
//
// In 'full' mode aiView() returns the server's game state itself (same object,
// no copy), so AI decisions and the seeded simulation stay byte-identical.
import { teamView, isHiddenInfo } from './visibility.js'
import { rsKey } from './constants.js'
import { impliedStock } from './stockSignal.js'

// Estimated stock before each past round (one value per history entry)
export function ownStockEstimates(view, slot) {
  const maxFish = view.params.maxFishPopulation
  let last = maxFish // no signal yet: assume an untouched fishery
  return view.verlauf.map(entry => {
    const est = impliedStock(entry[rsKey(slot)], maxFish)
    if (est != null) last = est
    return last
  })
}

// A team's view with its own stock estimates filled in for the hidden stock
// (fischbestand now, and fischbestand of every history entry for the trend).
// Unchanged if nothing is hidden.
export function withOwnEstimates(view, slot) {
  if (!isHiddenInfo(view)) return view
  const est = ownStockEstimates(view, slot)
  const current = est.length > 0 ? est[est.length - 1] : view.params.maxFishPopulation
  return {
    ...view,
    fischbestand: current,
    verlauf: view.verlauf.map((entry, i) => ({ ...entry, fischbestand: est[i] })),
  }
}

// The game state an AI team in slot `slot` decides on. Use .teams[slot] of
// the result as the AI's own team (in 'full' mode: the server's team object).
export function aiView(gameState, slot) {
  return withOwnEstimates(teamView(gameState, slot), slot)
}
