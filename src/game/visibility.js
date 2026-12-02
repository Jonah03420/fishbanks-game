// What one team gets to SEE of the game. Every piece of game state the server
// sends to a team (game-started, round-complete, game-ended, rejoined,
// listings-updated, room-updated) passes through teamView() — see server/io.js.
//
// Currently every team sees everything: fish stock, history (verlauf, incl.
// the other teams' round summaries), all teams' fleets, balances and catches,
// all auction listings and bids. Step 3c (information asymmetry, cf. the
// showFishStock / showOtherCatches switches in gameState.params) only has to
// change this one function. It must not modify `gameState`: return a filtered
// copy instead.
//
// gameState: the server's game state of the room; slotIndex: the team's slot.
export function teamView(gameState, slotIndex) {
  // Every call site must say WHICH team is looking (needed from step 3c on)
  if (!Number.isInteger(slotIndex)) throw new TypeError(`teamView: slot index expected, got ${slotIndex}`)
  return gameState
}
