import { shipsLabel, lotPrice } from '../../game/listingFormat'
import TableScroll from './TableScroll'
import { Gavel } from 'lucide-react'
import NoData from '../NoData'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

// Auction history: every sold listing, newest first (shadcn Table)
export default function AuctionHistory({ auctionHistory }) {
    return (
        <div className="bg-white/10 rounded-xl p-3">
            <h3 className="font-bold text-sm mb-2">Auction History</h3>
            {(auctionHistory || []).length === 0 ? (
                <NoData icon={Gavel}>No auction sales yet.</NoData>
            ) : (
                <TableScroll>
                <Table className="text-xs">
                    <TableHeader>
                        <TableRow className="border-white/10 hover:bg-transparent">
                            <TableHead className="h-7 px-2 text-blue-200">Round</TableHead>
                            <TableHead className="h-7 px-2 text-blue-200">Sale</TableHead>
                            <TableHead className="h-7 px-2 text-blue-200 text-right">Price</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {[...(auctionHistory || [])].reverse().map((ev, i) => (
                            <TableRow key={i} className="border-white/5 hover:bg-white/5">
                                <TableCell className="px-2 py-1 text-blue-200 tabular-nums">Round {ev.runde}</TableCell>
                                <TableCell className="px-2 py-1 text-white">
                                    {shipsLabel(ev.ships)}
                                    {ev.sellerName ? ` (${ev.sellerName})` : ''} → {ev.kaeufer}
                                </TableCell>
                                <TableCell className="px-2 py-1 text-yellow-300 text-right tabular-nums">{lotPrice(ev.ships, ev.preis)}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
                </TableScroll>
            )}
        </div>
    )
}
