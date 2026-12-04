// Key Moments of the end screen (EndPage.jsx). Display only, reads the
// history. verlauf[i].fischbestand is the stock BEFORE round verlauf[i].runde,
// so the stock after round N is the next entry, or the final stock after the
// last round (the same convention as the collapse round on the end screen).

// The stock after round verlauf[i].runde (never below 0)
function stockAfter(verlauf, i, finalStock) {
  return Math.max(0, verlauf[i + 1]?.fischbestand ?? finalStock ?? 0)
}

// "Lowest Fish Stock": the lowest stock after any round, the final stock
// included: { runde, wert } (runde = the round after which it was that low;
// the earliest one on a tie), or null when no round was played
export function lowestStock(verlauf, finalStock) {
  const v = verlauf || []
  let low = null
  for (let i = 0; i < v.length; i++) {
    const wert = stockAfter(v, i, finalStock)
    if (low == null || wert < low.wert) low = { runde: v[i].runde, wert }
  }
  return low
}

// Stock trend line of the end screen's Key Moments (EndPage.jsx), shown when
// no single round lost more than 150 fish. "Stock remained stable" only when
// the final sustainability band (sustainability.js) is 'sustainable', so it
// never contradicts the Final Status or the score card; otherwise the net
// change of the game. Display only, reads the history.
//   verlauf: the history (pre-round stock per round), finalStock: stock at
//   the end, band: finalStockRating(...).level of the final stock
// Returns { kind: 'stable' | 'decline' | 'growth', delta, rounds }:
//   delta = finalStock - stock before round 1, rounds = rounds played
export function stockTrend(verlauf, finalStock, band) {
  const v = verlauf || []
  const start = v[0]?.fischbestand ?? finalStock
  const delta = Math.round(Math.max(0, finalStock ?? 0) - Math.max(0, start ?? 0))
  const rounds = v.length
  if (band === 'sustainable') return { kind: 'stable', delta, rounds }
  return { kind: delta < 0 ? 'decline' : 'growth', delta, rounds }
}
