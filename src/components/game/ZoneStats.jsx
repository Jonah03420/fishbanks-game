import { GAME_CONFIG } from '../../game/fishLogic'
import { catchPerShip } from '../../game/stockSignal'
import TableScroll from './TableScroll'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

const HIDDEN = 'hidden'
const NUM = 'text-right tabular-nums'

// Zone Statistics table: catch, revenue and profit per ship at the current fish density.
// fishDichte null = stock hidden ('Original' mode): every value that depends on
// the density reads "hidden"; the team's own catch per ship of the last round
// is shown instead (ownRoundSummary). shadcn Table, numbers right-aligned.
export function ZoneStats({ params, fishDichte, fishPct, ownRoundSummary }) {
    const hidden    = fishDichte == null
    const sqrtD     = Math.sqrt(Math.max(0, fishDichte ?? 0))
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
    const pCls      = v => hidden ? 'text-blue-200' : v >= 0 ? 'text-green-200' : 'text-red-200'
    const fmt       = v => hidden ? HIDDEN : v.toFixed(1)
    const eur       = v => hidden ? HIDDEN : `${v.toFixed(1)}\u00a0€`
    const signedEur = v => hidden ? HIDDEN : `${v >= 0 ? '+' : ''}${v.toFixed(1)}\u00a0€`
    const rows = [
        { label: 'Catch/Ship',   h: '0',             c: fmt(cCatch),      d: fmt(dCatch) },
        { label: 'Fish Price',   h: `${fishPrice}\u00a0€`, c: `${fishPrice}\u00a0€`,  d: `${fishPrice}\u00a0€` },
        { label: 'Revenue/Ship', h: '0\u00a0€',            c: eur(cRev),        d: eur(dRev) },
        { label: 'Op Cost/Ship', h: `${hCost}\u00a0€`,     c: `${cCost}\u00a0€`,      d: `${dCost}\u00a0€` },
    ]
    const own = hidden ? catchPerShip(ownRoundSummary) : null
    return (
        <div className="bg-white/5 rounded-lg p-2.5">
            <div className="text-xs font-bold text-blue-200 mb-1">Zone Statistics ({hidden ? 'fish density hidden' : 'current fish density'})</div>
            <TableScroll>
            <Table className="text-xs">
                <TableHeader>
                    <TableRow className="border-white/10 hover:bg-transparent">
                        <TableHead className="h-6 px-1" />
                        <TableHead className={`h-6 px-1 text-blue-200 ${NUM}`}>Harbor</TableHead>
                        <TableHead className={`h-6 px-1 text-blue-200 ${NUM}`}>Coastal</TableHead>
                        <TableHead className={`h-6 px-1 text-blue-200 ${NUM}`}>Deep Sea</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.map(row => (
                        <TableRow key={row.label} className="border-white/5 hover:bg-transparent">
                            <TableHead scope="row" className="h-5 px-1 py-0 font-normal text-blue-200">{row.label}</TableHead>
                            <TableCell className={`px-1 py-0 leading-5 text-blue-100 ${NUM}`}>{row.h}</TableCell>
                            <TableCell className={`px-1 py-0 leading-5 text-blue-100 ${NUM}`}>{row.c}</TableCell>
                            <TableCell className={`px-1 py-0 leading-5 text-blue-100 ${NUM}`}>{row.d}</TableCell>
                        </TableRow>
                    ))}
                    <TableRow className="border-t border-white/10 font-bold hover:bg-transparent">
                        <TableHead scope="row" className="h-5 px-1 py-0 font-bold text-blue-200">Profit/Ship</TableHead>
                        <TableCell className={`px-1 py-0 leading-5 ${NUM} ${pCls(hProfit)}`}>−{hCost}&nbsp;€</TableCell>
                        <TableCell className={`px-1 py-0 leading-5 ${NUM} ${pCls(cProfit)}`}>{signedEur(cProfit)}</TableCell>
                        <TableCell className={`px-1 py-0 leading-5 ${NUM} ${pCls(dProfit)}`}>{signedEur(dProfit)}</TableCell>
                    </TableRow>
                </TableBody>
            </Table>
            </TableScroll>
            {hidden ? (
                <div className="text-xs text-blue-200 mt-1">
                    {own
                        ? <>Your catch last round: {own.coastal != null ? `${own.coastal.toFixed(1)}/ship coastal` : 'no coastal ships'} · {own.deep != null ? `${own.deep.toFixed(1)}/ship deep sea` : 'no deep-sea ships'} (max 15 / 25 at a full stock)</>
                        : 'Fish density hidden – your own catch per ship will be your only signal.'}
                </div>
            ) : (
                <div className="text-xs text-blue-200 mt-1">Based on current fish density: {fishPct}%</div>
            )}
        </div>
    )
}

// Expected This Round: catch, revenue and costs of the current allocation (preview only;
// the real result is calculated by the server). fishDichte null = stock hidden:
// catch, revenue and net income read "hidden" (the operating costs are known).
export function ExpectedRound({ params, fishDichte, harbor, coastal, deepSea }) {
    const hidden = fishDichte == null
    const sqrtD = Math.sqrt(Math.max(0, fishDichte ?? 0))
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
            <div className="grid grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))] gap-x-3 text-xs leading-relaxed mb-2">
                <div className="text-blue-200">Catch: {hidden ? <span className="text-blue-200">{HIDDEN}</span> : <span className="text-white font-bold">~{expCatch}</span>}</div>
                <div className="text-blue-200">Revenue: {hidden ? <span className="text-blue-200">{HIDDEN}</span> : <span className="text-green-200">+{expRev.toLocaleString()}&nbsp;€</span>}</div>
                <div className="text-blue-200">Op costs: <span className="text-red-200">−{expOp.toLocaleString()}&nbsp;€</span></div>
            </div>
            {hidden ? (
                <div className="flex items-center justify-between rounded-lg px-2.5 py-1.5 bg-white/5 border border-white/10">
                    <span className="text-xs font-bold text-blue-100">Net income</span>
                    <span className="font-bold text-base text-blue-100">{HIDDEN}</span>
                </div>
            ) : (
            <div className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 ${expNet >= 0 ? 'bg-green-500/15 border border-green-400/20' : 'bg-red-500/15 border border-red-400/20'}`}>
                <span className="text-xs font-bold text-blue-100">Net income</span>
                <span className={`font-bold text-base ${expNet >= 0 ? 'text-green-200' : 'text-red-200'}`}>
                    {expNet >= 0 ? '+' : ''}{expNet.toLocaleString()}&nbsp;€
                </span>
            </div>
            )}
        </div>
    )
}
