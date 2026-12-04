import { istKollabiert } from './fishLogic.js'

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

// "Final Status" line of the end screen: the rating's own label, lower case
export const STATUS_LABEL = {
  sustainable: 'sustained', atRisk: 'at risk', unsustainable: 'unsustainable', collapsed: 'collapsed',
}

// The one classification of the final stock for the whole end screen (score
// card, Final Status, Key Moments, Learning Reflection), so they never
// disagree: { score, band, collapsed, status }. collapsed = the game's
// collapse (below 1 % of capacity, istKollabiert); status = STATUS_LABEL of
// the band (the caller words a real collapse with its threshold).
export function finalStockRating(fischbestand, maxFisch) {
  const score = sustainabilityScore(fischbestand, maxFisch)
  const band = sustainabilityBand(score)
  return { score, band, collapsed: istKollabiert(fischbestand, maxFisch), status: STATUS_LABEL[band] }
}
