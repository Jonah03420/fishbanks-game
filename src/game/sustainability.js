import { istKollabiert } from './fishLogic.js'

// Sustainability score of the end screen (EndPage.jsx): the remaining fish
// stock in % of the capacity, 0–100. The bands and their labels are used by
// the score card and by the reflection card, so both always agree.
// Thresholds unchanged: > 60 sustainable, > 40 at risk, > 20 unsustainable,
// otherwise "critical". "Collapsed" is not a score band: it is the game's
// collapse only (stock below 1 % of capacity, istKollabiert in fishLogic.js),
// see finalStockRating.
export function sustainabilityScore(fischbestand, maxFisch) {
  return Math.round((Math.max(0, fischbestand) / maxFisch) * 100)
}

export function sustainabilityBand(score) {
  if (score > 60) return 'sustainable'
  if (score > 40) return 'atRisk'
  if (score > 20) return 'unsustainable'
  return 'critical'
}

// Label of each level of the final stock: the four score bands plus the
// game's collapse (below 1 % of capacity), which outranks the band
export const LEVEL_LABEL = {
  sustainable: 'Sustainable', atRisk: 'At Risk', unsustainable: 'Unsustainable', critical: 'Critical',
  collapsed: 'Collapsed',
}
// Score bands only (without the collapse)
export const BAND_LABEL = {
  sustainable: LEVEL_LABEL.sustainable, atRisk: LEVEL_LABEL.atRisk,
  unsustainable: LEVEL_LABEL.unsustainable, critical: LEVEL_LABEL.critical,
}

// "Final Status" line of the end screen (the collapse is worded with its
// threshold by the caller)
export const STATUS_LABEL = {
  sustainable: 'sustained', atRisk: 'at risk', unsustainable: 'unsustainable', critical: 'critical',
  collapsed: 'collapsed',
}

// The one classification of the final stock for the whole end screen (score
// card, Final Status, Key Moments, Learning Reflection), so they never
// disagree: { score, band, collapsed, level, label, status }.
//   band      score band (sustainable | atRisk | unsustainable | critical)
//   collapsed the game's collapse (below 1 % of capacity, istKollabiert)
//   level     'collapsed' when collapsed, else the band
//   label     LEVEL_LABEL of the level ("Collapsed" only for a real collapse)
//   status    STATUS_LABEL of the level (Final Status)
export function finalStockRating(fischbestand, maxFisch) {
  const score = sustainabilityScore(fischbestand, maxFisch)
  const band = sustainabilityBand(score)
  const collapsed = istKollabiert(fischbestand, maxFisch)
  const level = collapsed ? 'collapsed' : band
  return { score, band, collapsed, level, label: LEVEL_LABEL[level], status: STATUS_LABEL[level] }
}
