import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import AnimatedNumber from '../AnimatedNumber'

// Fish stock bar (Dashboard tab). fishDichte = stock / capacity; null (and
// showFishStock false) while the stock is hidden ('Original' information mode).
// Visible: Progress bar coloured by the share of capacity (> 60 % good,
// > 30 % warn, else bad) and the rolling stock number; the bar is a
// progressbar for assistive tech (aria-valuenow = stock, aria-valuemax =
// capacity, label "Fish stock 3,787 of 6,000").
// Hidden: exactly the markup of before (full neutral bar, no number, no
// progress value), so nothing hints at the real stock.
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

// 'Original' mode: unchanged from before the redesign
function HiddenFishStock() {
    return (
        <div className="flex-none bg-white/10 border border-white/5 rounded-xl px-3 py-2">
            <div className="flex justify-between items-center mb-1">
                <span className="font-bold text-sm">Fish Stock</span>
                <span className="font-bold text-sm text-blue-200">Hidden by instructor</span>
            </div>
            <div className="w-full rounded-full h-3 overflow-hidden mb-1 relative" style={{ background: 'rgba(255,255,255,0.12)' }}>
                <div
                    className="absolute top-0 right-0 h-full fish-bar-transition rounded-r-full"
                    style={{ width: '0%', background: 'rgba(10,20,40,0.8)' }}
                />
                <div className="absolute inset-0 rounded-full fish-bar-transition" style={{ background: '#3b82f6' }} />
            </div>
            <div className="text-xs text-blue-200">
                Hidden – your catch per ship is your only signal
            </div>
        </div>
    )
}
