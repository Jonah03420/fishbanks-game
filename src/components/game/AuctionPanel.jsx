import { IconGavel } from '../icons'
import AuctionListingCard from './AuctionListingCard'

// PRIMARY ship market: list own ships for auction, live listings of all teams
export default function AuctionPanel({ activeTeam, listings, mySlotIndex, socket, roomCode, newListingPrice, setNewListingPrice, newListingCount, setNewListingCount }) {
    function handleListShip() {
        if (!activeTeam || newListingCount < 1 || activeTeam.fleet - newListingCount < 1 || !newListingPrice) return
        socket.emit('create-listing', {
            roomCode,
            ships: newListingCount,
            askingPrice: Math.max(1, newListingPrice),
        })
        setNewListingCount(1)
    }

    return (
        <div className="bg-indigo-900/30 border border-indigo-400/30 rounded-xl p-3 mb-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mb-3">
                <IconGavel className="w-4 h-4 text-indigo-200" />
                <span className="font-bold text-sm text-indigo-100">Ship Auction</span>
                <span className="text-xs text-indigo-200">— primary ship market · negotiate your price</span>
            </div>

            {/* List Ship for Sale */}
            {activeTeam.fleet > 1 && (
                <div className="bg-white/5 border border-indigo-400/20 rounded-lg p-2.5 mb-3">
                    <div className="text-xs font-bold text-indigo-200 mb-2">List Ships for Sale</div>
                    <div className="flex gap-2 items-end mb-2 flex-wrap">
                        <div>
                            <label htmlFor="listing-price" className="block text-xs text-blue-200 mb-1">{newListingCount > 1 ? 'Asking price (€, total)' : 'Asking price (€)'}</label>
                            <input
                                id="listing-price"
                                type="number"
                                inputMode="numeric"
                                min={1}
                                step={10}
                                value={newListingPrice}
                                onChange={e => setNewListingPrice(e.target.value === '' ? '' : parseInt(e.target.value) || '')}
                                className="w-24 max-sm:min-h-11 bg-white/10 border border-white/20 rounded px-2 py-1 text-sm text-white"
                            />
                        </div>
                        <div>
                            <label htmlFor="listing-ships" className="block text-xs text-blue-200 mb-1">Ships (max {activeTeam.fleet - 1})</label>
                            <input
                                id="listing-ships"
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={activeTeam.fleet - 1}
                                value={newListingCount}
                                onChange={e => setNewListingCount(Math.max(1, Math.min(activeTeam.fleet - 1, parseInt(e.target.value) || 1)))}
                                className="w-16 max-sm:min-h-11 bg-white/10 border border-white/20 rounded px-2 py-1 text-sm text-white"
                            />
                        </div>
                        {newListingCount > 1 && Number(newListingPrice) > 0 && (
                            <div className="text-xs text-blue-200 pb-1.5">= {Math.round(newListingPrice / newListingCount).toLocaleString()}&nbsp;€/ship</div>
                        )}
                        <button
                            onClick={handleListShip}
                            className="bg-indigo-500/40 hover:bg-indigo-500/60 border border-indigo-400/40 text-xs font-bold px-4 py-1.5 max-sm:min-h-11 rounded-lg transition-colors text-indigo-100"
                        >
                            List for Auction
                        </button>
                    </div>
                    <div className="text-xs text-blue-200">
                        Ship removed immediately. 20s timer starts on first bid. All players see it live.
                    </div>
                </div>
            )}

            {/* Real-time auction cards */}
            {listings.length > 0 && (
                <div className="space-y-2 mb-2">
                    <div className="text-xs font-bold text-indigo-200 uppercase tracking-wide">Live Listings</div>
                    {listings.map(listing => (
                        <AuctionListingCard
                            key={listing.id}
                            listing={listing}
                            mySlotIndex={mySlotIndex}
                            myBalance={activeTeam?.bankBalance ?? 0}
                            socket={socket}
                            roomCode={roomCode}
                        />
                    ))}
                </div>
            )}

            {activeTeam.fleet <= 1 && listings.length === 0 && (
                <div className="text-xs text-indigo-200 italic">You need at least 2&nbsp;ships to list one for sale.</div>
            )}
        </div>
    )
}
