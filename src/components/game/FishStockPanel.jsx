import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import AnimatedNumber from '../AnimatedNumber'
import Sparkline from '../Sparkline'
import { rsKey } from '../../game/constants'
import { catchPerShip } from '../../game/stockSignal'
import { signed } from '../../lib/format'

// Fish stock bar (Dashboard tab). fishDichte = stock / capacity; null (and
// showFishStock false) while the stock is hidden ('Original' information mode).
// Visible: Progress bar coloured by the share of capacity (> 60 % good,
// > 30 % warn, else bad) and the rolling stock number; the bar is a
// progressbar for assistive tech (aria-valuenow = stock, aria-valuemax =
// capacity, label "Fish stock 3,787 of 6,000").
// Hidden: neutral striped placeholder track, no number, no progress value.
// Delays (learning objective 1): the change since last round and a sparkline
// of the stock per round (verlauf[].fischbestand is the stock BEFORE that
// round, the current stock is the last point). In the hidden mode, instead,
// the trend of the team's own catch per ship (its only signal of the stock).
export default function FishStockPanel({ fischbestand, maxFisch, fishDichte, fishPct, showFishStock, verlauf = [], activeSlot = null }) {
    if (!showFishStock) return <HiddenFishStock verlauf={verlauf} activeSlot={activeSlot} />
    const prevStock = verlauf.at(-1)?.fischbestand
    const delta = typeof prevStock === 'number' ? Math.round(fischbestand) - Math.round(prevStock) : null
    const series = [...verlauf.map(v => v.fischbestand), fischbestand]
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
            <div className="flex items-center gap-2 text-xs">
                <span className={text}>{level === 'good' ? 'Healthy' : level === 'warn' ? 'Endangered' : 'Critical!'}</span>
                {delta != null && (
                    <span data-stock-delta className={delta < 0 ? 'text-red-200' : 'text-blue-100'}>
                        {signed(delta)} since last round
                    </span>
                )}
                <Sparkline
                    values={series}
                    label={`Fish stock per round: ${series.map(v => Math.round(v).toLocaleString()).join(', ')}`}
                    className="ml-auto h-5 w-24 sm:w-32 text-cyan-300"
                />
            </div>
        </Card>
    )
}

// 'Original' mode / stock hidden by the instructor: a neutral placeholder
// track (muted, diagonal stripes) of fixed look – no progressbar role, no
// value, no width that depends on data – so nothing hints at the real stock.
function HiddenFishStock({ verlauf, activeSlot }) {
    const perShip = Number.isInteger(activeSlot)
        ? verlauf.map(v => catchPerShip(v[rsKey(activeSlot)])?.total ?? null)
        : []
    const known = perShip.filter(v => v != null)
    const last = known.at(-1), prev = known.at(-2)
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
            <div className="flex items-center gap-2 text-xs text-blue-200">
                {last == null ? (
                    <span>Hidden – your catch per ship is your only signal</span>
                ) : (
                    <span data-catch-trend>
                        Your catch per ship: <span className="text-white font-bold">{last.toFixed(1)}</span>
                        {prev != null && <> ({signed(last - prev, '', 1)} vs. the round before)</>}
                    </span>
                )}
                <Sparkline
                    values={perShip}
                    label={`Your catch per ship per round: ${known.map(v => v.toFixed(1)).join(', ')}`}
                    className="ml-auto h-5 w-24 sm:w-32 text-cyan-300"
                />
            </div>
        </Card>
    )
}
