// Sustainability score of the end screen (EndPage.jsx): the remaining fish
// stock in % of the capacity, 0–100. The bands and their labels are used by
// the score card and by the reflection card, so both always agree.
// Thresholds unchanged: > 60 sustainable, > 40 at risk, > 20 unsustainable,
// otherwise "collapsed" (score label only; the game's collapse = stock below
// 1 % of capacity, istKollabiert in fishLogic.js).
export function sustainabilityScore(fischbestand, maxFisch) {
  return Math.round((Math.max(0, fischbestand) / maxFisch) * 100)
}

export function sustainabilityBand(score) {
  if (score > 60) return 'sustainable'
  if (score > 40) return 'atRisk'
  if (score > 20) return 'unsustainable'
  return 'collapsed'
}

export const BAND_LABEL = {
  sustainable: 'Sustainable', atRisk: 'At Risk', unsustainable: 'Unsustainable', collapsed: 'Collapsed',
}
