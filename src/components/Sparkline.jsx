// Tiny trend line (no axes) for a short series, e.g. the fish stock per round.
// null values are gaps (skipped). The line is decoration: the panel next to it
// states the numbers in text; `label` describes the trend for screen readers.
// The y range fits the data but spans at least 15 % of the largest value, so
// small noise doesn't look like a crash and a real decline stays visible.
export default function Sparkline({ values, label, className = '', stroke = 'currentColor' }) {
    const pts = values.map((v, i) => [i, v]).filter(([, v]) => typeof v === 'number' && Number.isFinite(v))
    if (pts.length < 2) return null
    const W = 100, H = 24, PAD = 2
    const ys = pts.map(([, v]) => v)
    const max = Math.max(...ys)
    const span = Math.max(max - Math.min(...ys), Math.abs(max) * 0.15) || 1
    const min = max - span
    const last = values.length - 1 || 1
    const xy = ([i, v]) => [PAD + (i / last) * (W - 2 * PAD), PAD + (1 - (v - min) / span) * (H - 2 * PAD)]
    const d = pts.map((p, k) => `${k ? 'L' : 'M'}${xy(p).map(n => n.toFixed(1)).join(' ')}`).join(' ')
    const [ex, ey] = xy(pts.at(-1))
    return (
        <svg role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={className} data-sparkline>
            <path d={d} fill="none" stroke={stroke} strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
            <circle cx={ex} cy={ey} r="1.8" fill={stroke} />
        </svg>
    )
}
