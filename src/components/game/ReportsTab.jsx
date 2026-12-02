import FishGraph from '../FishGraph'
import { GAME_CONFIG } from '../../game/fishLogic'
import { teamHex } from '../../game/teamColors'
import { rsKey } from '../../game/rules'
import TeamDot from '../TeamDot'
import { IncomeChart, FishPerShipChart } from './ReportCharts'

// Tab 2: annual report per team, income chart, fishery graph and data.
// 'Original' information mode (stock sent as null): only the own team's report
// and charts; fish stock history and fishery data read "hidden".
export default function ReportsTab({ gameState, activeSlot, showOtherCatches, maxFisch, selectedTeamForIncome, onSelectTeam }) {
    const stockHidden = gameState.fischbestand == null
    // Slots whose round data this team can see
    const visibleSlots = gameState.teams.map((_, slot) => slot)
        .filter(slot => stockHidden ? slot === activeSlot : (showOtherCatches || !gameState.teams[slot].istKI))
    return (
        // One column on phones and tablets, two on desktop
        <div className="p-2 sm:p-3 flex flex-col lg:flex-row gap-3">

            {/* Left column: Annual Report */}
            <div className="flex-1 flex flex-col gap-3 min-w-0">
                <h3 className="text-xs font-medium text-blue-200 uppercase tracking-wide mb-1">Annual Report</h3>
                    {visibleSlots.map(slot => (
                        <AnnualReport key={slot} team={gameState.teams[slot]} slot={slot} verlauf={gameState.verlauf} />
                    ))}

                {gameState.verlauf.length > 0 && (
                    <IncomeChart gameState={gameState} selectableSlots={stockHidden ? visibleSlots : null} selectedTeamForIncome={selectedTeamForIncome} onSelectTeam={onSelectTeam} />
                )}
            </div>

            {/* Right column: Graph + Fishery Data */}
            <div className="w-full lg:w-[32%] lg:flex-none flex flex-col gap-3 min-w-0">

                <h3 className="text-xs font-medium text-blue-200 uppercase tracking-wide mb-1">Fishery Report</h3>

                {/* FishGraph — component has its own bg-white/10 rounded-xl */}
                <div className="h-60 sm:h-[300px]">
                    <FishGraph verlauf={gameState.verlauf} maxFisch={maxFisch} hidden={stockHidden} />
                </div>

                <FisheryDataTable gameState={gameState} hidden={stockHidden} />

                {gameState.verlauf.length > 0 && (
                    <FishPerShipChart gameState={gameState} slots={stockHidden ? visibleSlots : null} />
                )}
            </div>
        </div>
    )
}

const marketNet = r => (r.auctionSaleIncome || 0) - (r.auctionBuyCost || 0) + (r.quickSellIncome || 0) - (r.quickBuyCost || 0)

// Table of one team's rounds (from the round summaries in verlauf)
function AnnualReport({ team, slot, verlauf }) {
    const rows = []

    // Round 0 starting state — derive from the first round summary if available
    const firstRs = verlauf[0]?.[rsKey(slot)]
    const startBal = firstRs?.startBalance ?? GAME_CONFIG.startGuthaben
    rows.push({ runde: 0, isStart: true, balance: startBal })

    // Historical rounds
    for (let i = 0; i < verlauf.length; i++) {
        const v = verlauf[i]
        const rs = v[rsKey(slot)]
        if (rs) {
            rows.push({ runde: v.runde, isStart: false, ...rs })
        } else if (i === verlauf.length - 1 && team.roundSummary) {
            rows.push({ runde: v.runde, isStart: false, ...team.roundSummary })
        }
    }

    const dataRows = rows.filter(r => !r.isStart)
    const totCatch = dataRows.reduce((s, r) => s + (r.fang || 0), 0)
    const totRev   = dataRows.reduce((s, r) => s + (r.fishRevenue || 0), 0)
    const totMarket = dataRows.reduce((s, r) => s + marketNet(r), 0)
    const totOp    = dataRows.reduce((s, r) => s + (r.opCosts || 0), 0)
    const totInt   = dataRows.reduce((s, r) => s + (r.zinsen || 0), 0)
    const totOrd   = dataRows.reduce((s, r) => s + (r.orderCost || 0), 0)

    return (
        <div className="bg-white/10 border border-white/5 rounded-xl p-3 border-l-4"
            style={{ borderLeftColor: teamHex(team.farbe) }}>
            <div className="flex items-center gap-2 mb-2">
                <TeamDot farbe={team.farbe} />
                <span className="font-bold text-sm">{team.name}</span>
                {team.istKI && (
                    <span className="text-xs text-blue-200 bg-blue-500/15 px-1.5 py-0.5 rounded">
                        AI · {team.aiDifficulty === 'hard' ? 'Hard' : 'Easy'}
                    </span>
                )}
            </div>
            <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse whitespace-nowrap">
                    <thead>
                        <tr className="text-blue-200 border-b border-white/10">
                            <th className="text-left py-1 pr-2 font-medium">Rnd</th>
                            <th className="text-right py-1 px-1 font-medium">Catch</th>
                            <th className="text-right py-1 px-1 font-medium">Revenue</th>
                            <th className="text-right py-1 px-1 font-medium">Market ±€</th>
                            <th className="text-right py-1 px-1 font-medium">Op Cost</th>
                            <th className="text-right py-1 px-1 font-medium">Interest</th>
                            <th className="text-right py-1 px-1 font-medium">Orders</th>
                            <th className="text-right py-1 pl-1 font-medium">Balance</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((r, i) => (
                            <tr key={i} className={`border-b border-white/5 ${i % 2 !== 0 ? 'bg-white/5' : ''}`}>
                                <td className="py-0.5 pr-2 text-blue-200">{r.isStart ? 'Start' : r.runde}</td>
                                <td className="py-0.5 px-1 text-right">{r.isStart ? '—' : (r.fang || 0)}</td>
                                <td className="py-0.5 px-1 text-right text-green-200">{r.isStart ? '—' : `+${(r.fishRevenue || 0).toLocaleString()}\u00a0€`}</td>
                                <td className="py-0.5 px-1 text-right">
                                    {r.isStart ? '—' : (() => {
                                        const net = marketNet(r)
                                        return net === 0 ? <span className="text-blue-200">—</span>
                                            : <span className={net > 0 ? 'text-green-200' : 'text-red-200'}>{net > 0 ? '+' : ''}{net.toLocaleString()}&nbsp;€</span>
                                    })()}
                                </td>
                                <td className="py-0.5 px-1 text-right text-red-200">{r.isStart ? '—' : `−${(r.opCosts || 0).toLocaleString()}\u00a0€`}</td>
                                <td className="py-0.5 px-1 text-right">
                                    {r.isStart ? '—' : (
                                        <span className={(r.zinsen || 0) >= 0 ? 'text-green-200' : 'text-red-200'}>
                                            {(r.zinsen || 0) >= 0 ? '+' : ''}{(r.zinsen || 0).toLocaleString()}&nbsp;€
                                        </span>
                                    )}
                                </td>
                                <td className="py-0.5 px-1 text-right text-red-200">
                                    {r.isStart ? '—' : ((r.orderCost || 0) > 0 ? `−${(r.orderCost || 0).toLocaleString()}\u00a0€` : '—')}
                                </td>
                                <td className="py-0.5 pl-1 text-right font-bold">{(r.finalBalance ?? r.balance ?? 0).toLocaleString()}&nbsp;€</td>
                            </tr>
                        ))}
                        {dataRows.length > 0 && (
                            <tr className="border-t border-white/20 font-bold text-blue-200 bg-white/5">
                                <td className="py-1 pr-2">Total</td>
                                <td className="py-1 px-1 text-right">{totCatch}</td>
                                <td className="py-1 px-1 text-right text-green-200">+{totRev.toLocaleString()}&nbsp;€</td>
                                <td className={`py-1 px-1 text-right ${totMarket >= 0 ? 'text-green-200' : 'text-red-200'}`}>{totMarket >= 0 ? '+' : ''}{totMarket.toLocaleString()}&nbsp;€</td>
                                <td className="py-1 px-1 text-right text-red-200">−{totOp.toLocaleString()}&nbsp;€</td>
                                <td className="py-1 px-1 text-right">{totInt >= 0 ? '+' : ''}{totInt.toLocaleString()}&nbsp;€</td>
                                <td className="py-1 px-1 text-right text-red-200">−{totOrd.toLocaleString()}&nbsp;€</td>
                                <td className="py-1 pl-1 text-right">{team.bankBalance.toLocaleString()}&nbsp;€</td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    )
}

// Fishery Data table: stock, total catch and natural growth per round
// (hidden: 'Original' information mode, all three are unknown to the teams)
function FisheryDataTable({ gameState, hidden }) {
    return (
        <div className="bg-white/10 rounded-xl p-3">
            <h3 className="font-bold text-sm mb-2">Fishery Data</h3>
            {hidden ? (
                <p className="text-sm text-blue-200">Stock, total catch and growth: hidden until the end of the game. Your own catch per ship (chart below) is your signal.</p>
            ) : gameState.verlauf.length === 0 ? (
                <p className="text-sm text-blue-200">No data yet – complete the first round.</p>
            ) : (
                <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse whitespace-nowrap">
                    <thead>
                        <tr className="text-blue-200 border-b border-white/10">
                            <th className="text-left py-1.5 pr-3 font-medium">Rnd</th>
                            <th className="text-right py-1.5 px-2 font-medium">Stock</th>
                            <th className="text-right py-1.5 px-2 font-medium">Catch</th>
                            <th className="text-right py-1.5 pl-2 font-medium">Growth</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr className="border-b border-white/5 text-blue-200">
                            <td className="py-1 pr-3">Start</td>
                            <td className="py-1 px-2 text-right">{(gameState.params?.startingFishStock ?? GAME_CONFIG.startFischbestand).toLocaleString()}</td>
                            <td className="py-1 px-2 text-right">—</td>
                            <td className="py-1 pl-2 text-right">—</td>
                        </tr>
                        {gameState.verlauf.map((v, i) => {
                            const fishAfter = i + 1 < gameState.verlauf.length
                                ? (gameState.verlauf[i + 1].fischbestand ?? 0)
                                : gameState.fischbestand
                            const growth = fishAfter - (v.fischbestand ?? 0) + (v.gesamtFang ?? 0)
                            return (
                                <tr key={i} className={`border-b border-white/5 ${i % 2 !== 0 ? 'bg-white/5' : ''}`}>
                                    <td className="py-1 pr-3 text-blue-200">{v.runde}</td>
                                    <td className="py-1 px-2 text-right">{(v.fischbestand ?? 0).toLocaleString()}</td>
                                    <td className="py-1 px-2 text-right text-red-200">{(v.gesamtFang ?? 0).toLocaleString()}</td>
                                    <td className={`py-1 pl-2 text-right ${growth >= 0 ? 'text-green-200' : 'text-red-200'}`}>
                                        {growth >= 0 ? '+' : ''}{growth.toLocaleString()}
                                    </td>
                                </tr>
                            )
                        })}
                    </tbody>
                </table>
                </div>
            )}
        </div>
    )
}
