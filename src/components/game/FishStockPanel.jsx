import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import AnimatedNumber from '../AnimatedNumber'

// Fish stock bar (Dashboard tab). fishDichte = stock / capacity; null (and
// showFishStock false) while the stock is hidden ('Original' information mode).
// Visible: Progress bar coloured by the share of capacity (> 60 % good,
// > 30 % warn, else bad) and the rolling stock number; the bar is a
// progressbar for assistive tech (aria-valuenow = stock, aria-valuemax =
// capacity, label "Fish stock 3,787 of 6,000").
// Hidden: neutral striped placeholder track, no number, no progress value.
export default function FishStockPanel({ fischbestand, maxFisch, fishDichte, fishPct, showFishStock }) {
    if (!showFishStock) return <HiddenFishStock />
    const level = fishDichte > 0.60 ? 'good' : fishDichte > 0.30 ? 'warn' : 'bad'
    // full class names (Tailwind only sees complete strings)
    const bar = {
        good: '[&>[data-slot=progress-indicator]]:bg-green-500',
        warn: '[&>[data-slot=progress-indicator]]:bg-amber-400',
        bad:  '[&>[data-slot=progress-indicator]]:bg-red-500',
    }[level]
    // value of the progressbar (aria-valuenow, max = capacity); clamped, as Radix needs 0..max
    const stock = Math.min(maxFisch, Math.max(0, Math.round(fischbestand)))
    const text = { good: 'text-green-200', warn: 'text-yellow-300', bad: 'text-red-200' }[level]
    return (
        <Card className={`flex-none gap-1 py-2 px-3 bg-white/10 ring-white/5 text-base text-white ${fishDichte <= 0.30 ? 'pulse-critical' : ''}`}>
            <div className="flex justify-between items-center">
                <span className="font-bold text-sm">Fish Stock</span>
                <span className="font-bold text-sm">
                    <AnimatedNumber value={Math.max(0, fischbestand)} /> / {maxFisch.toLocaleString()}
                </span>
            </div>
            <Progress
                value={stock}
                max={maxFisch}
                aria-label={`Fish stock ${stock.toLocaleString()} of ${maxFisch.toLocaleString()}`}
                getValueLabel={() => `${stock.toLocaleString()} of ${maxFisch.toLocaleString()} fish, ${fishPct}% of capacity`}
                className={`h-3 bg-white/12 ${bar} [&>[data-slot=progress-indicator]]:duration-600`}
            />
            <div className={`text-xs ${text}`}>
                {level === 'good' ? 'Healthy' : level === 'warn' ? 'Endangered' : 'Critical!'}
            </div>
        </Card>
    )
}

// 'Original' mode / stock hidden by the instructor: a neutral placeholder
// track (muted, diagonal stripes) of fixed look – no progressbar role, no
// value, no width that depends on data – so nothing hints at the real stock.
function HiddenFishStock() {
    return (
        <Card className="flex-none gap-1 py-2 px-3 bg-white/10 ring-white/5 text-base text-white">
            <div className="flex justify-between items-center">
                <span className="font-bold text-sm">Fish Stock</span>
                <span className="font-bold text-sm text-blue-200">Hidden by instructor</span>
            </div>
            <div
                data-stock-placeholder
                aria-hidden="true"
                className="h-3 w-full rounded-full border border-dashed border-white/20 bg-white/5 bg-[repeating-linear-gradient(135deg,rgb(255_255_255/0.10)_0_6px,transparent_6px_12px)]"
            />
            <div className="text-xs text-blue-200">
                Hidden – your catch per ship is your only signal
            </div>
        </Card>
    )
}
