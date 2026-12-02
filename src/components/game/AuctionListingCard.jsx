import { useState, useEffect } from 'react'
import { serverNow } from '../../game/serverClock'
import { shipCount, shipsLabel, lotPrice } from '../../game/listingFormat'
import { IconAlertTriangle, IconCheck, IconTrophy } from '../icons'
import TeamDot from '../TeamDot'

// One live auction listing (Market tab): countdown, bid input, pass/cancel.
export default function AuctionListingCard({ listing, mySlotIndex, myBalance, socket, roomCode }) {
    const [now, setNow] = useState(() => serverNow())
    const [bidInput, setBidInput] = useState('')
    const maxBid = Math.max(0, myBalance)

    // Server-authoritative countdown: end time from the server, local clock
    // corrected by the server clock offset (serverClock.js). Ticks only while running.
    const running = !!listing.timerEndsAt && listing.status === 'open'
    useEffect(() => {
        if (!running) return
        const iv = setInterval(() => setNow(serverNow()), 100)
        return () => clearInterval(iv)
    }, [running])
    const duration = listing.timerDurationMs || 20000
    const timeLeft = running ? Math.min(duration, Math.max(0, listing.timerEndsAt - now)) : null

    const isSeller  = listing.sellerSlot === mySlotIndex
    const isWinning = listing.topBidderSlot === mySlotIndex
    const hasBid    = listing.topBid != null
    const isPassed  = (listing.passedBy || []).includes(mySlotIndex)
    const secLeft   = timeLeft != null ? Math.ceil(timeLeft / 1000) : null
    const minNext   = (listing.topBid != null ? listing.topBid : listing.askingPrice - 1) + 1

    function placeBid() {
        const amount = parseInt(bidInput) || 0
        if (amount < listing.askingPrice || amount <= (listing.topBid ?? 0) || amount > maxBid) return
        socket.emit('place-bid', { roomCode, listingId: listing.id, amount })
        setBidInput('')
    }

    if (listing.status === 'sold') {
        return (
            <div className="bg-green-900/30 border border-green-400/30 rounded-lg p-3">
                <div className="text-xs text-blue-200 mb-1 flex items-center gap-1.5">
                    <TeamDot farbe={listing.sellerFarbe} />{listing.sellerName} — {shipsLabel(listing.ships)}, asking {lotPrice(listing.ships, listing.askingPrice)}
                </div>
                <div className="text-sm font-bold text-green-200 flex items-center gap-1.5">
                    <IconCheck className="w-3.5 h-3.5" /> Sold to {listing.resolution?.buyerName} for {lotPrice(listing.ships, listing.resolution?.price)}
                </div>
            </div>
        )
    }

    if (listing.status === 'returned') {
        return (
            <div className="bg-white/5 border border-white/10 rounded-lg p-3 opacity-60">
                <div className="text-xs text-blue-200 mb-1">
                    {listing.sellerFarbe} {listing.sellerName} — {shipsLabel(listing.ships)}, asking {lotPrice(listing.ships, listing.askingPrice)}
                </div>
                <div className="text-sm text-blue-200">↩️ No bids — ship returned to seller</div>
            </div>
        )
    }

    return (
        <div className={`border rounded-lg p-3 ${isWinning ? 'border-green-400/40 bg-green-900/20' : 'border-white/15 bg-white/5'}`}>
            <div className="flex items-start justify-between mb-1.5">
                <div>
                    <div className="text-xs font-bold text-white">
                        {listing.sellerFarbe} {listing.sellerName} — {shipCount(listing.ships)}
                    </div>
                    <div className="text-xs text-blue-200">asking {lotPrice(listing.ships, listing.askingPrice)}</div>
                </div>
                <div className="shrink-0 ml-2">
                    {isSeller && !hasBid && (
                        <button
                            onClick={() => socket.emit('cancel-listing', { roomCode, listingId: listing.id })}
                            className="text-xs bg-red-500/20 hover:bg-red-500/40 border border-red-400/30 px-2 py-0.5 max-sm:min-h-11 max-sm:min-w-11 rounded transition-colors text-red-200"
                        >
                            Cancel
                        </button>
                    )}
                    {isSeller && hasBid && <span className="text-xs text-blue-200 bg-white/10 px-2 py-0.5 rounded">Your listing</span>}
                    {!isSeller && isWinning && <span className="text-xs text-green-200 bg-green-900/40 px-2 py-0.5 rounded flex items-center gap-1"><IconTrophy className="w-3 h-3" />Winning</span>}
                    {!isSeller && hasBid && !isWinning && <span className="text-xs text-red-200 bg-red-900/30 px-2 py-0.5 rounded flex items-center gap-1"><IconAlertTriangle className="w-3 h-3" />Outbid</span>}
                    {!isSeller && !hasBid && !isPassed && <span className="text-xs text-blue-200">No bids yet</span>}
                    {!isSeller && isPassed && !hasBid && <span className="text-xs text-blue-200">Passed</span>}
                </div>
            </div>

            {hasBid && (
                <div className="text-xs text-blue-200 mb-2">
                    Top bid: <span className="font-bold text-white">{lotPrice(listing.ships, listing.topBid)}</span>
                    {' '}by <span className="text-blue-200">{listing.topBidderName}</span>
                </div>
            )}

            {secLeft != null && (
                <div className="mb-2">
                    <div className="flex justify-between text-xs mb-0.5">
                        <span className="text-blue-200">Timer</span>
                        <span className={secLeft <= 3 ? 'text-red-200 font-bold' : secLeft <= 6 ? 'text-yellow-400' : 'text-green-200'}>{secLeft}s</span>
                    </div>
                    <div className="w-full bg-white/10 rounded-full h-1.5 overflow-hidden">
                        <div
                            className={`h-1.5 rounded-full transition-none ${secLeft <= 6 ? 'bg-red-400' : secLeft <= 12 ? 'bg-yellow-400' : 'bg-green-400'}`}
                            style={{ width: `${Math.min(100, (timeLeft / (listing.timerDurationMs || 20000)) * 100)}%` }}
                        />
                    </div>
                </div>
            )}

            {!isSeller && !isPassed && (
                <div className="flex gap-2 items-center mt-1">
                    <input
                        type="number"
                        inputMode="numeric"
                        aria-label={`Your bid for ${shipCount(listing.ships)} from ${listing.sellerName} (€${listing.ships > 1 ? ', total' : ''})`}
                        min={minNext}
                        max={maxBid}
                        step={10}
                        value={bidInput}
                        onChange={e => setBidInput(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && placeBid()}
                        placeholder={`≥ ${minNext.toLocaleString()}\u00a0€${listing.ships > 1 ? ' total' : ''}`}
                        className={`flex-1 bg-white/10 border rounded px-2 py-1 max-sm:min-h-11 text-xs min-w-0 ${
                            (parseInt(bidInput) || 0) > maxBid ? 'border-red-400/50 text-red-200' : 'border-white/20 text-white'
                        }`}
                    />
                    <button
                        onClick={placeBid}
                        disabled={(parseInt(bidInput) || 0) > maxBid}
                        className="bg-blue-500/30 hover:bg-blue-500/50 disabled:opacity-40 disabled:cursor-not-allowed border border-blue-400/30 text-xs font-medium px-3 py-1 max-sm:min-h-11 max-sm:min-w-11 rounded transition-colors whitespace-nowrap"
                    >
                        Bid
                    </button>
                    {/* The top bidder can't pass (server rejects it too) */}
                    {!isWinning && (
                        <button
                            onClick={() => socket.emit('pass-listing', { roomCode, listingId: listing.id })}
                            className="bg-white/10 hover:bg-white/20 border border-white/10 text-xs text-blue-200 px-3 py-1 max-sm:min-h-11 rounded transition-colors"
                        >
                            Pass
                        </button>
                    )}
                </div>
            )}
            {!isSeller && isPassed && (
                <div className="text-xs text-blue-200 mt-1">You passed on this listing</div>
            )}
        </div>
    )
}
