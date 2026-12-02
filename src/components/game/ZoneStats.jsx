import { GAME_CONFIG } from '../../game/fishLogic'

// Zone Statistics table: catch, revenue and profit per ship at the current fish density
export function ZoneStats({ params, fishDichte, fishPct }) {
    const sqrtD     = Math.sqrt(Math.max(0, fishDichte))
    const fishPrice = params?.fishPrice   ?? GAME_CONFIG.fischPreis
    const hCost     = params?.harborCost  ?? GAME_CONFIG.harborCost
    const cCost     = params?.coastalCost ?? GAME_CONFIG.coastalCost
    const dCost     = params?.deepSeaCost ?? GAME_CONFIG.deepSeaCost
    const cCatch    = 15 * sqrtD
    const dCatch    = 25 * sqrtD
    const cRev      = cCatch * fishPrice
    const dRev      = dCatch * fishPrice
    const hProfit   = -hCost
    const cProfit   = cRev - cCost
    const dProfit   = dRev - dCost
    const pCls      = v => v >= 0 ? 'text-green-300' : 'text-red-300'
    const fmt       = v => v.toFixed(1)
    const rows = [
        { label: 'Catch/Ship',   h: '0',             c: fmt(cCatch),      d: fmt(dCatch) },
        { label: 'Fish Price',   h: `${fishPrice}€`, c: `${fishPrice}€`,  d: `${fishPrice}€` },
        { label: 'Revenue/Ship', h: '0€',            c: `${fmt(cRev)}€`,  d: `${fmt(dRev)}€` },
        { label: 'Op Cost/Ship', h: `${hCost}€`,     c: `${cCost}€`,      d: `${dCost}€` },
    ]
    return (
        <div className="bg-white/5 rounded-lg p-2.5">
            <div className="text-xs font-bold text-blue-200 mb-1">Zone Statistics (current fish density)</div>
            <div className="grid grid-cols-4 gap-x-2 text-xs mb-0.5">
                <div />
                <div className="font-medium text-blue-200 text-center">Harbor</div>
                <div className="font-medium text-blue-200 text-center">Coastal</div>
                <div className="font-medium text-blue-200 text-center">Deep Sea</div>
            </div>
            {rows.map(row => (
                <div key={row.label} className="grid grid-cols-4 gap-x-2 text-xs leading-5 border-t border-white/5">
                    <div className="text-blue-400">{row.label}</div>
                    <div className="text-center text-blue-100">{row.h}</div>
                    <div className="text-center text-blue-100">{row.c}</div>
                    <div className="text-center text-blue-100">{row.d}</div>
                </div>
            ))}
            <div className="grid grid-cols-4 gap-x-2 text-xs leading-5 border-t border-white/10 mt-0.5 pt-0.5 font-bold">
                <div className="text-blue-400">Profit/Ship</div>
                <div className={`text-center ${pCls(hProfit)}`}>−{hCost}€</div>
                <div className={`text-center ${pCls(cProfit)}`}>{cProfit >= 0 ? '+' : ''}{fmt(cProfit)}€</div>
                <div className={`text-center ${pCls(dProfit)}`}>{dProfit >= 0 ? '+' : ''}{fmt(dProfit)}€</div>
            </div>
            <div className="text-xs text-blue-500 mt-1">Based on current fish density: {fishPct}%</div>
        </div>
    )
}

// Expected This Round: catch, revenue and costs of the current allocation (preview only;
// the real result is calculated by the server)
export function ExpectedRound({ params, fishDichte, harbor, coastal, deepSea }) {
    const sqrtD = Math.sqrt(Math.max(0, fishDichte))
    const fishP = params?.fishPrice ?? GAME_CONFIG.fischPreis
    const hCst = params?.harborCost ?? GAME_CONFIG.harborCost
    const cCst = params?.coastalCost ?? GAME_CONFIG.coastalCost
    const dCst = params?.deepSeaCost ?? GAME_CONFIG.deepSeaCost
    const expCatch = Math.round((coastal * 15 + deepSea * 25) * sqrtD)
    const expRev = expCatch * fishP
    const expOp = harbor * hCst + coastal * cCst + deepSea * dCst
    const expNet = expRev - expOp
    return (
        <div className="bg-white/5 rounded-lg p-2.5">
            <div className="text-xs font-bold text-blue-200 mb-1.5">Expected This Round</div>
            <div className="grid grid-cols-3 gap-x-3 text-xs leading-relaxed mb-2">
                <div className="text-blue-300">Catch: <span className="text-white font-bold">~{expCatch}</span></div>
                <div className="text-blue-300">Revenue: <span className="text-green-300">+{expRev.toLocaleString()}€</span></div>
                <div className="text-blue-300">Op costs: <span className="text-red-300">−{expOp.toLocaleString()}€</span></div>
            </div>
            <div className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 ${expNet >= 0 ? 'bg-green-500/15 border border-green-400/20' : 'bg-red-500/15 border border-red-400/20'}`}>
                <span className="text-xs font-bold text-blue-200">Net income</span>
                <span className={`font-bold text-base ${expNet >= 0 ? 'text-green-300' : 'text-red-300'}`}>
                    {expNet >= 0 ? '+' : ''}{expNet.toLocaleString()}€
                </span>
            </div>
        </div>
    )
}
