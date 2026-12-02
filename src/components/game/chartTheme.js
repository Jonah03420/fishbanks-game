import { createElement } from 'react'

// Shared look of the recharts charts on the game screen (Reports, Market tabs)

export const CHART_MARGIN = { top: 4, right: 8, left: -10, bottom: 0 }
export const GRID_STROKE = 'rgba(255,255,255,0.1)'
// Text colours reach WCAG AA on the dark panels (blue-200 / blue-100)
export const AXIS_TICK = { fill: '#bedbff', fontSize: 10 }
export const TOOLTIP_STYLE = { backgroundColor: '#1e3a5f', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 8, fontSize: 11 }
export const LEGEND_STYLE = { fontSize: 10, color: '#bedbff' }
// Legend entries: the series colour stays on the icon, the label is drawn in
// a light neutral colour (team colours like purple or red are too dark as text)
export const LEGEND_TEXT_COLOR = '#dbeafe'
export const legendText = value => createElement('span', { style: { color: LEGEND_TEXT_COLOR } }, value)
export const roundLabel = label => `Round ${label}`
// shadcn ChartTooltipContent: its label gets the series name for numeric x
// values, so the round is read from the data row
export const roundFromPayload = (_, payload) => roundLabel(payload?.[0]?.payload?.runde)
// eur(1234) → "1,234 €" (tooltip values)
export const eur = v => `${v.toLocaleString()}\u00a0€`

// Axis ticks: 950 → "950", 1,250 → "1.25k", 1,500 → "1.5k", 12,000 → "12k",
// −1,500 → "−1.5k" (up to two decimals, so neighbouring ticks never read the same)
const COMPACT = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 })
export const compactTick = v => COMPACT.format(v).replace('K', 'k').replace('-', '−')
// ChartContainer paints tick text in muted-foreground (blue-200); charts whose
// ticks are blue-100 (#dbeafe: FishGraph, end screen) keep it with this class
export const TICK_KEEP = '[&_.recharts-cartesian-axis-tick_text]:fill-[#dbeafe]!'
