import { lotPrice } from '../../game/listingFormat'

// Auction history: every sold listing, newest first
export default function AuctionHistory({ auctionHistory }) {
    return (
        <div className="bg-white/10 rounded-xl p-3">
            <h3 className="font-bold text-sm mb-2">Auction History</h3>
            {(auctionHistory || []).length === 0 ? (
                <p className="text-xs text-blue-400">No auction sales yet.</p>
            ) : (
                <div className="space-y-1">
                    {[...(auctionHistory || [])].reverse().map((ev, i) => (
                        <div key={i} className="flex justify-between text-xs bg-white/5 rounded px-2.5 py-1">
                            <span className="text-blue-300">Round {ev.runde}</span>
                            <span className="text-white">
                                {ev.ships || 1} ship{(ev.ships || 1) !== 1 ? 's' : ''}
                                {ev.sellerName ? ` (${ev.sellerName})` : ''} → {ev.kaeufer}
                            </span>
                            <span className="text-yellow-300">{lotPrice(ev.ships, ev.preis)}</span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}
