import { createElement } from 'react'

// Shared look of the recharts charts on the game screen (Reports, Market tabs)

// left 0: the Y axes size themselves to their labels (width="auto")
export const CHART_MARGIN = { top: 4, right: 8, left: 0, bottom: 0 }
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

// "Nice" axis ticks: steps of 1, 2, 2.5 or 5 × 10^n (e.g. 0 / 500 / 1,000 /
// 1,500), about `count` intervals; recharts gets them as domain + ticks, so
// it never invents in-between values like 1,050.
// - zero: the axis includes 0 (amounts, counts); false: fits the values
//   (market price), padded by 10 % if they are all the same
// - min / max: fixed ends (fish stock axis 0 … capacity)
// - integer: no fractional steps (2.5 only from 25 upwards)
export function niceTicks(values, { count = 4, zero = true, min, max, integer = true } = {}) {
    const finite = values.filter(Number.isFinite)
    let lo = min ?? (finite.length ? Math.min(...finite) : 0)
    let hi = max ?? (finite.length ? Math.max(...finite) : 0)
    if (zero) { lo = Math.min(0, lo); hi = Math.max(0, hi) }
    if (hi === lo) {
        const pad = Math.abs(hi) * 0.1 || 1
        if (min == null) lo -= zero && lo === 0 ? 0 : pad
        if (max == null) hi += pad
    }
    const raw = (hi - lo) / count
    const mag = 10 ** Math.floor(Math.log10(raw))
    const factors = integer && mag < 10 ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10]
    let step = factors.map(f => f * mag).find(st => st >= raw * (1 - 1e-9))
    if (integer) step = Math.max(1, step)
    const start = min ?? Math.floor(lo / step + 1e-9) * step
    const end = max ?? Math.ceil(hi / step - 1e-9) * step
    const ticks = []
    for (let i = 0, v = start; v <= end + step * 1e-6; v = start + ++i * step) ticks.push(Math.round(v * 1e6) / 1e6 || 0)
    // a fixed end that is not on the step (e.g. capacity 5,500) still gets its tick
    if (ticks[ticks.length - 1] < end) ticks.push(end)
    return { domain: [start, end], ticks }
}
// Tick label: the full number with thousands separators ("1,500", "−500")
export const axisNumber = v => `${v < 0 ? '−' : ''}${Math.abs(v).toLocaleString()}`
export const axisEur = v => `${axisNumber(v)}\u00a0€`
// ChartContainer paints tick text in muted-foreground (blue-200); charts whose
// ticks are blue-100 (#dbeafe: FishGraph, end screen) keep it with this class
export const TICK_KEEP = '[&_.recharts-cartesian-axis-tick_text]:fill-[#dbeafe]!'
