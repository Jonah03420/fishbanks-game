import FishGraph from '../FishGraph'
import { GAME_CONFIG } from '../../game/fishLogic'
import { teamHex } from '../../game/teamColors'
import { rsKey } from '../../game/rules'
import TeamDot from '../TeamDot'
import { IncomeChart, FishPerShipChart } from './ReportCharts'
import { ChartPlaceholder } from '../NoData'
import FisheryDataTable from './FisheryDataTable'
import { signed, cost } from '../../lib/format'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

// Tab 2: annual report per team, income chart, fishery graph and data.
// A team chooser (toggle group) on top picks whose annual report and income
// chart are shown: the own team (default), another team or "All teams".
// Fishery Data runs full width below the charts.
// 'Original' information mode (stock sent as null): only the own team's report
// and charts (no chooser); fish stock history reads "hidden", the fishery data
// table keeps only the round, the ship price and the own catch.
// Loaded lazily by GamePage (own chunk, with @tanstack/react-table).
// selectedTeamForIncome: a slot or 'all' (state in GamePage)
export default function ReportsTab({ gameState, activeSlot, roomCode, showOtherCatches, maxFisch, selectedTeamForIncome, onSelectTeam }) {
    const stockHidden = gameState.fischbestand == null
    // Slots whose round data this team can see
    const visibleSlots = gameState.teams.map((_, slot) => slot)
        .filter(slot => stockHidden ? slot === activeSlot : (showOtherCatches || !gameState.teams[slot].istKI))
    // A team whose data is hidden can't be the selected one: back to the own team
    const fallback = visibleSlots.includes(activeSlot) ? activeSlot : visibleSlots[0]
    const selected = selectedTeamForIncome === 'all'
        ? (visibleSlots.length > 1 ? 'all' : fallback)
        : (visibleSlots.includes(selectedTeamForIncome) ? selectedTeamForIncome : fallback)
    const reportSlots = selected === 'all' ? visibleSlots : [selected].filter(slot => slot != null)
    // Own team first, then the others in slot order
    const chooserSlots = [...visibleSlots].sort((a, b) => (b === activeSlot) - (a === activeSlot))
    return (
        <div className="p-2 sm:p-3 flex flex-col gap-3">
            {visibleSlots.length > 1 && (
                <TeamChooser teams={gameState.teams} slots={chooserSlots} value={selected} onChange={onSelectTeam} />
            )}

            {/* One column on phones and tablets, two on desktop */}
            <div className="flex flex-col lg:flex-row gap-3">
                {/* Left column: Annual Report + income */}
                <div className="flex-1 flex flex-col gap-3 min-w-0">
                    <h3 className="text-xs font-medium text-blue-200 uppercase tracking-wide mb-1">Annual Report</h3>
                    {reportSlots.map(slot => (
                        <AnnualReport key={slot} team={gameState.teams[slot]} slot={slot} verlauf={gameState.verlauf} />
                    ))}

                    {gameState.verlauf.length > 0 ? (
                        <IncomeChart gameState={gameState} selected={selected} slots={visibleSlots} />
                    ) : <ChartPlaceholder title="Income & Expenses per Year" />}
                </div>

                {/* Right column: fish stock graph + fish per ship */}
                <div className="w-full lg:w-[38%] lg:flex-none flex flex-col gap-3 min-w-0">
                    <h3 className="text-xs font-medium text-blue-200 uppercase tracking-wide mb-1">Fishery Report</h3>

                    {/* FishGraph — component has its own bg-white/10 rounded-xl */}
                    <div className="h-60 sm:h-[300px]">
                        <FishGraph verlauf={gameState.verlauf} maxFisch={maxFisch} hidden={stockHidden} />
                    </div>

                    {gameState.verlauf.length > 0 ? (
                        <FishPerShipChart gameState={gameState} slots={stockHidden ? visibleSlots : null} />
                    ) : <ChartPlaceholder title="Fish per Ship per Year" />}
                </div>
            </div>

            {/* Full width below the charts */}
            <FisheryDataTable gameState={gameState} activeSlot={activeSlot} roomCode={roomCode} hidden={stockHidden} />
        </div>
    )
}

// Single choice: one team or all teams (shadcn ToggleGroup, role "radio")
function TeamChooser({ teams, slots, value, onChange }) {
    const item = 'h-auto min-w-0 gap-1 text-xs font-normal px-2.5 py-1.5 max-sm:min-h-11 rounded-md bg-white/5 text-blue-200 hover:bg-white/15 hover:text-white data-[state=on]:bg-white/15 data-[state=on]:text-white data-[state=on]:ring-1 data-[state=on]:ring-white/30'
    return (
        <div className="flex flex-wrap items-center gap-2">
            <span id="reports-team" className="text-xs font-medium text-blue-200 uppercase tracking-wide">Team</span>
            <ToggleGroup
                type="single"
                spacing={1}
                value={String(value)}
                onValueChange={v => { if (v !== '') onChange(v === 'all' ? 'all' : Number(v)) }}
                aria-labelledby="reports-team"
                className="flex-wrap"
            >
                {slots.map(slot => (
                    <ToggleGroupItem key={slot} value={String(slot)} className={item}>
                        <TeamDot farbe={teams[slot].farbe} />
                        <span>{teams[slot].name}</span>
                    </ToggleGroupItem>
                ))}
                <ToggleGroupItem value="all" className={item}>All teams</ToggleGroupItem>
            </ToggleGroup>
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
                                <td className="py-0.5 px-1 text-right text-green-200">{r.isStart ? '—' : signed(r.fishRevenue || 0, '€')}</td>
                                <td className="py-0.5 px-1 text-right">
                                    {r.isStart ? '—' : (() => {
                                        const net = marketNet(r)
                                        return net === 0 ? <span className="text-blue-200">—</span>
                                            : <span className={net > 0 ? 'text-green-200' : 'text-red-200'}>{signed(net, '€')}</span>
                                    })()}
                                </td>
                                <td className="py-0.5 px-1 text-right text-red-200">{r.isStart ? '—' : cost(r.opCosts || 0, '€')}</td>
                                <td className="py-0.5 px-1 text-right">
                                    {r.isStart ? '—' : (
                                        <span className={(r.zinsen || 0) >= 0 ? 'text-green-200' : 'text-red-200'}>
                                            {signed(r.zinsen || 0, '€')}
                                        </span>
                                    )}
                                </td>
                                <td className="py-0.5 px-1 text-right text-red-200">
                                    {r.isStart ? '—' : ((r.orderCost || 0) > 0 ? cost(r.orderCost, '€') : '—')}
                                </td>
                                <td className="py-0.5 pl-1 text-right font-bold">{(r.finalBalance ?? r.balance ?? 0).toLocaleString()}&nbsp;€</td>
                            </tr>
                        ))}
                        {dataRows.length > 0 && (
                            <tr className="border-t border-white/20 font-bold text-blue-200 bg-white/5">
                                <td className="py-1 pr-2">Total</td>
                                <td className="py-1 px-1 text-right">{totCatch}</td>
                                <td className="py-1 px-1 text-right text-green-200">{signed(totRev, '€')}</td>
                                <td className={`py-1 px-1 text-right ${totMarket >= 0 ? 'text-green-200' : 'text-red-200'}`}>{signed(totMarket, '€')}</td>
                                <td className="py-1 px-1 text-right text-red-200">{cost(totOp, '€')}</td>
                                <td className="py-1 px-1 text-right">{signed(totInt, '€')}</td>
                                <td className="py-1 px-1 text-right text-red-200">{cost(totOrd, '€')}</td>
                                <td className="py-1 pl-1 text-right">{team.bankBalance.toLocaleString()}&nbsp;€</td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    )
}
