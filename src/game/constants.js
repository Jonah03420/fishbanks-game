// Constants shared by rules.js, visibility.js, stockSignal.js and aiView.js.
// Own module so those files don't have to import each other (rules.js
// re-exports all three).

// Per-team fields in each history entry (gs.verlauf) are keyed by slot index,
// never by team name: net worth and round summary of team `slot`.
export const nwKey = slot => `nw_${slot}`
export const rsKey = slot => `rs_${slot}`

// Fish per ship and round at density 1
export const MAX_CATCH_PER_SHIP = { coastal: 15, deep: 25 }
