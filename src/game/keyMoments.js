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

// "Largest Single Decline": the biggest drop within one round, from the stock
// before the round to the stock after it, the last round included:
// { runde, delta } (runde = the round in which the stock dropped, delta > 0;
// the earliest one on a tie), or null when the stock never dropped
export function largestDecline(verlauf, finalStock) {
  const v = verlauf || []
  let best = null
  for (let i = 0; i < v.length; i++) {
    const before = Math.max(0, v[i].fischbestand ?? 0)
    const delta = Math.round(before - stockAfter(v, i, finalStock))
    if (delta > 0 && (best == null || delta > best.delta)) best = { runde: v[i].runde, delta }
  }
  return best
}

// Rows of the end screen's "Fish Stock & Net Worth" chart, all values AFTER
// round N at x = N (net worth in verlauf is already the post-round value), so
// the stock and the net worth of one point belong together. x = 0 is the
// start: the stock before round 1, no net worth. [] when no round was played.
export function historyChartData(verlauf, finalStock) {
  const v = verlauf || []
  if (v.length === 0) return []
  const start = { runde: 0, fischbestand: Math.max(0, v[0].fischbestand ?? 0) }
  return [start, ...v.map((e, i) => ({ ...e, fischbestand: stockAfter(v, i, finalStock) }))]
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
