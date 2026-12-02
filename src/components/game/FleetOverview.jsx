import { rankOf, ordinal } from '../../game/ranking'
import TeamDot from '../TeamDot'
import TableScroll from './TableScroll'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

// Fleet overview — sorted by net worth (ties share a rank). In the 'Original'
// information mode the other teams' balances and net worth are hidden (null):
// then the teams keep their slot order and rank, balance and net worth read
// "hidden" (a rank from partial data would be wrong).
// shadcn Table in a ScrollArea (scrolls sideways inside the card on phones);
// numbers right-aligned with tabular figures. Own row: cyan bar on the left
// edge (plus the "You" badge).
const hiddenCell = <span className="text-blue-200 font-normal">hidden</span>
const NUM = 'text-right tabular-nums'

export default function FleetOverview({ teams, activeSlot, marketShipPrice }) {
    const hidden = teams.some(t => t.netWorth == null)
    const withSlot = teams.map((t, slot) => ({ ...t, slot }))
    const ranked = hidden ? withSlot : withSlot.sort((a, b) => b.netWorth - a.netWorth)
    return (
        <div className="bg-white/10 rounded-xl p-3">
            <h3 className="font-bold text-sm mb-2">Fleet Overview</h3>
            <TableScroll>
            <Table className="min-w-[560px] text-xs">
                <TableHeader>
                    <TableRow className="border-white/10 hover:bg-transparent">
                        <TableHead className="h-7 px-3 text-blue-200 w-12">Rank</TableHead>
                        <TableHead className="h-7 px-2 text-blue-200">Team</TableHead>
                        <TableHead className={`h-7 px-2 text-blue-200 ${NUM}`}>Ships</TableHead>
                        <TableHead className={`h-7 px-2 text-blue-200 ${NUM}`}>Fleet Value</TableHead>
                        <TableHead className={`h-7 px-2 text-blue-200 ${NUM}`}>Balance</TableHead>
                        <TableHead className={`h-7 px-3 text-blue-200 ${NUM}`}>Net Worth</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {ranked.map(team => {
                        const rank = hidden ? null : rankOf(team, ranked)
                        const fleetValue = team.fleet * marketShipPrice
                        const isLeader = rank === 1
                        const isMe = team.slot === activeSlot
                        return (
                            <TableRow key={team.slot}
                                data-me={isMe || undefined}
                                className={`border-white/5 ${isLeader ? 'bg-yellow-500/15 hover:bg-yellow-500/20' : isMe ? 'bg-cyan-500/10 hover:bg-cyan-500/15' : 'hover:bg-white/5'}`}>
                                <TableCell
                                    className={`px-3 py-1.5 font-bold ${isLeader ? 'text-yellow-300' : 'text-blue-200'} ${isMe ? 'shadow-[inset_3px_0_0_0_var(--color-cyan-400)]' : ''}`}
                                >
                                    {rank == null ? hiddenCell : ordinal(rank)}
                                </TableCell>
                                <TableCell className={`px-2 py-1.5 font-bold ${isLeader ? 'text-yellow-100' : ''}`}>
                                    <span className="flex items-center gap-1.5 min-w-0">
                                        <TeamDot farbe={team.farbe} /><span className="truncate max-w-[12rem]">{team.name}</span>
                                        {team.istKI && <span className="shrink-0 text-[10px] font-bold text-white bg-white/10 border border-white/20 px-1 py-0.5 rounded" title="Played by the computer">AI</span>}
                                        {isMe && <span className="shrink-0 text-[10px] font-bold text-cyan-200 bg-cyan-500/15 border border-cyan-400/30 px-1 py-0.5 rounded">You</span>}
                                    </span>
                                </TableCell>
                                <TableCell className={`px-2 py-1.5 text-blue-200 ${NUM}`}>
                                    {team.fleet}{(team.shipsInDelivery || 0) > 0 ? <span className="text-green-200"> +{team.shipsInDelivery}</span> : ''}
                                </TableCell>
                                <TableCell className={`px-2 py-1.5 text-yellow-300 ${NUM}`}>{fleetValue.toLocaleString()}&nbsp;€</TableCell>
                                <TableCell className={`px-2 py-1.5 text-blue-200 ${NUM}`}>{team.bankBalance == null ? hiddenCell : `${team.bankBalance.toLocaleString()}\u00a0€`}</TableCell>
                                <TableCell className={`px-3 py-1.5 font-bold ${NUM} ${isLeader ? 'text-yellow-200' : 'text-white'}`}>{team.netWorth == null ? hiddenCell : `${team.netWorth.toLocaleString()}\u00a0€`}</TableCell>
                            </TableRow>
                        )
                    })}
                </TableBody>
            </Table>
            </TableScroll>
        </div>
    )
}
