// Per-team fields in each history entry (gs.verlauf) are keyed by slot index,
// never by team name: net worth and round summary of team `slot`.
// Own module so that rules.js, visibility.js and the AI view can share them
// without importing each other (rules.js re-exports both).
export const nwKey = slot => `nw_${slot}`
export const rsKey = slot => `rs_${slot}`
