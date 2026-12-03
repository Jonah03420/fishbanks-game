import { cost } from '../../lib/format'

// Order New Ships (shipyard): 0 … maxShipOrder, disabled in the final round
export default function OrderPanel({ isFinalRound, newShipPrice, maxShipOrder, safeShipsOrdered, bankBalance, onSelect }) {
    return (
        <div className="flex gap-2 items-start">
            <div className={`flex-1 rounded-lg px-2.5 py-1.5 ${isFinalRound ? 'bg-white/5 border border-white/10 opacity-60' : 'bg-cyan-500/10 border border-cyan-400/15'}`}>
                <div className="text-xs font-bold text-blue-200 mb-1">
                    Order New Ships
                    {isFinalRound
                        ? <span className="font-normal text-yellow-400"> · disabled in final round — ships ordered now would never arrive</span>
                        : <span className="font-normal text-blue-200"> · {newShipPrice.toLocaleString()}&nbsp;€ · next round · max {maxShipOrder}</span>
                    }
                </div>
                {isFinalRound ? (
                    <div className="text-xs text-blue-200 italic">Ship orders pay immediately but deliver next round, which doesn't exist after the final round.</div>
                ) : (
                    <div className="flex items-center gap-1 flex-wrap">
                        {Array.from({ length: maxShipOrder + 1 }, (_, i) => {
                            const overBudget = i > 0 && bankBalance != null && i * newShipPrice > bankBalance
                            return (
                                <button
                                    key={i}
                                    onClick={() => onSelect(i)}
                                    title={overBudget ? 'Will result in negative balance' : undefined}
                                    className={`min-w-[1.75rem] h-7 max-sm:min-w-11 max-sm:h-11 rounded px-1 font-bold text-sm transition-colors ${
                                        safeShipsOrdered === i
                                            ? 'bg-cyan-700 text-white'
                                            : overBudget
                                            ? 'bg-white/10 text-orange-200 hover:bg-white/20'
                                            : 'bg-white/15 hover:bg-white/25 text-white'
                                    }`}
                                >{i}</button>
                            )
                        })}
                        {safeShipsOrdered > 0 && (
                            <span className={`text-xs ml-0.5 ${safeShipsOrdered * newShipPrice > (bankBalance ?? 0) ? 'text-orange-200' : 'text-blue-200'}`}>{cost(safeShipsOrdered * newShipPrice, '€')}</span>
                        )}
                    </div>
                )}
            </div>
        </div>
    )
}
