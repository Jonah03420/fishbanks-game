import { teamHex } from '../../game/teamColors'
import { rankOf, ordinal } from '../../game/ranking'
import TeamDot from '../TeamDot'

// Fleet overview — sorted by net worth (ties share a rank). In the 'Original'
// information mode the other teams' balances and net worth are hidden (null):
// then the teams keep their slot order and rank, balance and net worth read
// "hidden" (a rank from partial data would be wrong).
const hiddenCell = <span className="text-blue-200 font-normal">hidden</span>

export default function FleetOverview({ teams, activeSlot, marketShipPrice }) {
    const hidden = teams.some(t => t.netWorth == null)
    const withSlot = teams.map((t, slot) => ({ ...t, slot }))
    const ranked = hidden ? withSlot : withSlot.sort((a, b) => b.netWorth - a.netWorth)
    return (
        <div className="bg-white/10 rounded-xl p-3">
            <h3 className="font-bold text-sm mb-2">Fleet Overview</h3>
            {/* Scrolls horizontally inside the card on narrow screens */}
            <div className="overflow-x-auto">
            <div className="min-w-[560px]">
            <div className="grid grid-cols-[3rem_minmax(9rem,2fr)_3.5rem_1fr_1fr_1fr] gap-x-2 text-xs text-blue-200 font-medium px-3 py-1 mb-1 border-b border-white/10">
                <div>Rank</div>
                <div>Team</div>
                <div className="text-center">Ships</div>
                <div className="text-right">Fleet Value</div>
                <div className="text-right">Balance</div>
                <div className="text-right">Net Worth</div>
            </div>
            <div className="space-y-1">
                {ranked.map(team => {
                    const rank = hidden ? null : rankOf(team, ranked)
                    const fleetValue = team.fleet * marketShipPrice
                    const isLeader = rank === 1
                    const isMe = team.slot === activeSlot
                    return (
                        <div key={team.slot}
                            className={`grid grid-cols-[3rem_minmax(9rem,2fr)_3.5rem_1fr_1fr_1fr] gap-x-2 text-xs rounded-lg px-3 py-1.5 items-center ${isLeader ? 'bg-yellow-500/15 border border-yellow-400/20' : 'bg-white/5'} ${isMe ? 'ring-2 ring-cyan-400/50' : ''}`}
                            style={isMe ? { boxShadow: `inset 0 0 0 1px ${teamHex(team.farbe)}55` } : undefined}>
                            <div className={`font-bold ${isLeader ? 'text-yellow-300' : 'text-blue-200'}`}>{rank == null ? hiddenCell : ordinal(rank)}</div>
                            <div className={`flex items-center gap-1.5 font-bold min-w-0 ${isLeader ? 'text-yellow-100' : ''}`}>
                                <TeamDot farbe={team.farbe} /><span className="truncate">{team.name}</span>
                                {team.istKI && <span className="shrink-0 text-[10px] font-bold text-blue-100 bg-white/10 border border-white/20 px-1 py-0.5 rounded" title="Played by the computer">AI</span>}
                                {isMe && <span className="shrink-0 text-[10px] font-bold text-cyan-200 bg-cyan-500/15 border border-cyan-400/30 px-1 py-0.5 rounded">You</span>}
                            </div>
                            <div className="text-center text-blue-200">{team.fleet}{(team.shipsInDelivery || 0) > 0 ? <span className="text-green-200"> +{team.shipsInDelivery}</span> : ''}</div>
                            <div className="text-right text-yellow-300">{fleetValue.toLocaleString()}&nbsp;€</div>
                            <div className="text-right text-blue-200">{team.bankBalance == null ? hiddenCell : `${team.bankBalance.toLocaleString()}\u00a0€`}</div>
                            <div className={`text-right font-bold ${isLeader ? 'text-yellow-200' : 'text-white'}`}>{team.netWorth == null ? hiddenCell : `${team.netWorth.toLocaleString()}\u00a0€`}</div>
                        </div>
                    )
                })}
            </div>
            </div>
            </div>
        </div>
    )
}
