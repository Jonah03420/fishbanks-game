// Fish stock bar (Dashboard tab). fishDichte = stock / capacity; null (and
// showFishStock false) while the stock is hidden ('Original' information mode).
export default function FishStockPanel({ fischbestand, maxFisch, fishDichte, fishPct, showFishStock }) {
    return (
        <div className={`flex-none bg-white/10 border border-white/5 rounded-xl px-3 py-2 ${showFishStock && fishDichte <= 0.30 ? 'pulse-critical' : ''}`}>
            <div className="flex justify-between items-center mb-1">
                <span className="font-bold text-sm">Fish Stock</span>
                {showFishStock
                    ? <span className="font-bold text-sm">{Math.max(0, fischbestand).toLocaleString()} / {maxFisch.toLocaleString()}</span>
                    : <span className="font-bold text-sm text-blue-200">Hidden by instructor</span>
                }
            </div>
            <div className="w-full rounded-full h-3 overflow-hidden mb-1 relative" style={{ background: 'rgba(255,255,255,0.12)' }}>
                {showFishStock && (
                    <div className="absolute inset-0 rounded-full" style={{ background: 'linear-gradient(to right, #ef4444, #f59e0b 40%, #22c55e 80%)' }} />
                )}
                <div
                    className="absolute top-0 right-0 h-full fish-bar-transition rounded-r-full"
                    style={{
                        width: showFishStock ? `${100 - fishPct}%` : '0%',
                        background: 'rgba(10,20,40,0.8)'
                    }}
                />
                {!showFishStock && (
                    <div className="absolute inset-0 rounded-full fish-bar-transition" style={{ background: '#3b82f6' }} />
                )}
            </div>
            <div className={`text-xs ${showFishStock ? (fishDichte > 0.60 ? 'text-green-200' : fishDichte > 0.30 ? 'text-yellow-300' : 'text-red-200') : 'text-blue-200'}`}>
                {showFishStock ? (fishDichte > 0.60 ? 'Healthy' : fishDichte > 0.30 ? 'Endangered' : 'Critical!') : 'Hidden – your catch per ship is your only signal'}
            </div>
        </div>
    )
}
