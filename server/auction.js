// Live ship auction: listings, bids, countdown timers, AI bidders.
// The settlement rule itself (who pays whom) is settleListing in src/game/rules.js.
import { berechneNetWorth, kiAuctionBidDecision, kiListingDecision } from '../src/game/fishLogic.js'
import { settleListing } from '../src/game/rules.js'
import { aiView } from '../src/game/aiView.js'
import { AUCTION_TIMER_MS, AI_BID_CAP_PER_LISTING } from './config.js'
import { rooms } from './rooms.js'
import { emitListings } from './io.js'
import { safeTimeout } from './safety.js'

// ─── Timers ───────────────────────────────────────────────────────────────────

const listingTimers = new Map() // key: `${roomCode}:${listingId}` → timeoutId
const aiEvalTimers = new Map()  // key: `${roomCode}:${listingId}` → timeoutId (debounced AI bid reaction)

export function clearListingTimer(roomCode, listingId) {
  const key = `${roomCode}:${listingId}`
  const id = listingTimers.get(key)
  if (id != null) { clearTimeout(id); listingTimers.delete(key) }
}

export function clearAIEvalTimer(roomCode, listingId) {
  const key = `${roomCode}:${listingId}`
  const id = aiEvalTimers.get(key)
  if (id != null) { clearTimeout(id); aiEvalTimers.delete(key) }
}

// ─── Listings and bids ────────────────────────────────────────────────────────

// A new, open listing of `ships` ships of `team` (slot `sellerSlot`)
export function makeListing(id, sellerSlot, team, ships, askingPrice) {
  return {
    id,
    sellerSlot,
    sellerName: team.name,
    sellerFarbe: team.farbe,
    ships,
    askingPrice,
    bids: {},
    topBid: null,
    topBidderSlot: null,
    topBidderName: null,
    status: 'open',
    timerEndsAt: null,
    passedBy: [],
    resolution: null,
    aiBidCount: 0,
  }
}

// Applies a validated bid to a listing (used by both human place-bid and AI reactions).
export function applyBid(room, roomCode, listing, slotIndex, bid) {
  const bidder = room.gameState.teams[slotIndex]
  if (!bidder) return

  listing.bids[slotIndex] = bid
  listing.topBid = bid
  listing.topBidderSlot = slotIndex
  listing.topBidderName = bidder.name
  // A team that bids is back in the auction (its earlier pass no longer counts)
  listing.passedBy = (listing.passedBy || []).filter(i => i !== slotIndex)

  clearListingTimer(roomCode, listing.id)
  listing.timerEndsAt = Date.now() + AUCTION_TIMER_MS
  listing.timerDurationMs = AUCTION_TIMER_MS
  const timerId = safeTimeout('resolve-listing', () => resolveListing(roomCode, listing.id), AUCTION_TIMER_MS)
  listingTimers.set(`${roomCode}:${listing.id}`, timerId)

  room.lastActivity = Date.now()
  emitListings(room)
}

// AI teams react to listing activity (new listings / human or AI bids) after a short,
// human-like delay. Debounced per listing so rapid-fire bids don't stack timers, and
// capped (AI_BID_CAP_PER_LISTING) so AI can't keep an auction open forever.
export function scheduleAIBidEvaluation(room, roomCode, listingId) {
  const key = `${roomCode}:${listingId}`
  clearAIEvalTimer(roomCode, listingId)
  const delay = 1800 + Math.random() * 3200 // 1.8–5s, feels like a real player reacting
  const timerId = safeTimeout('ai-bid-evaluation', () => {
    aiEvalTimers.delete(key)
    evaluateAIBids(room, roomCode, listingId)
  }, delay)
  aiEvalTimers.set(key, timerId)
}

function evaluateAIBids(room, roomCode, listingId) {
  if (room.phase !== 'game' || !room.gameState) return
  const gs = room.gameState
  const listing = (gs.auctionListings || []).find(l => l.id === listingId)
  if (!listing || listing.status !== 'open') return
  if ((listing.aiBidCount || 0) >= AI_BID_CAP_PER_LISTING) return

  let bestSlot = -1
  let bestBid = -1
  gs.teams.forEach((team, idx) => {
    if (idx === listing.sellerSlot || idx === listing.topBidderSlot || !team.istKI) return
    // Same information as a human team (src/game/aiView.js)
    const view = aiView(gs, idx)
    const bid = kiAuctionBidDecision(view.teams[idx], listing, view, gs.params)
    if (bid != null && bid > bestBid) { bestBid = bid; bestSlot = idx }
  })

  if (bestSlot === -1) return
  listing.aiBidCount = (listing.aiBidCount || 0) + 1
  applyBid(room, roomCode, listing, bestSlot, bestBid)
  console.log(`AI bid on ${listingId} in room ${roomCode}: ${bestBid}€ by slot ${bestSlot}`)

  // Give other AI (or a human) a chance to react to this bid
  scheduleAIBidEvaluation(room, roomCode, listingId)
}

// AI teams list surplus ships on the marketplace when fish stock is thin —
// a slower, better-priced alternative to the instant distress sale.
export function createAIListings(room) {
  const gs = room.gameState
  const newListings = []
  gs.teams.forEach((team, idx) => {
    if (!team.istKI) return
    const view = aiView(gs, idx)
    const decision = kiListingDecision(view.teams[idx], view, gs.params)
    if (!decision) return
    const count = Math.min(decision.ships, Math.max(0, team.fleet - 1))
    if (count <= 0) return

    team.fleet -= count
    team.netWorth = berechneNetWorth(team.bankBalance, team.fleet, gs.marketShipPrice)

    const listing = makeListing(`${room.code}-ai-${idx}-${gs.runde}-${Date.now()}`, idx, team, count, decision.askingPrice)
    gs.auctionListings.push(listing)
    newListings.push(listing)
  })
  return newListings
}

// Countdown over or everyone passed: settle the listing (sold / returned)
export function resolveListing(roomCode, listingId) {
  const room = rooms.get(roomCode)
  if (!room?.gameState) return
  const gs = room.gameState
  const listing = (gs.auctionListings || []).find(l => l.id === listingId)
  if (!listing || listing.status !== 'open') return

  clearListingTimer(roomCode, listingId)
  clearAIEvalTimer(roomCode, listingId)
  settleListing(gs, listing)

  room.lastActivity = Date.now()
  emitListings(room)
  console.log(`Listing ${listingId} resolved in room ${roomCode}: ${listing.status}`)
}
