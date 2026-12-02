// Auction events: create-listing, place-bid, cancel-listing, pass-listing.
import { berechneNetWorth } from '../../src/game/fishLogic.js'
import { safeOn } from '../safety.js'
import { emitListings } from '../io.js'
import {
  makeListing, applyBid, scheduleAIBidEvaluation, resolveListing, clearListingTimer, clearAIEvalTimer,
} from '../auction.js'
import { playerInGame } from './common.js'

export function registerAuctionHandlers(socket) {
  // ── create-listing ──────────────────────────────────────────────────────────
  safeOn(socket, 'create-listing', ({ roomCode, ships, askingPrice }) => {
    const p = playerInGame(socket, roomCode)
    if (!p) return
    const { code, room, slot } = p

    const team = room.gameState.teams[slot.slotIndex]
    if (!team) return
    const count = parseInt(ships)
    if (!Number.isInteger(count) || count < 1) return // 0 / invalid ships: rejected (was silently 1)
    const price = Math.max(1, parseInt(askingPrice) || 1)
    if (team.fleet - count < 1) return // must keep ≥1 ship

    team.fleet -= count
    team.netWorth = berechneNetWorth(team.bankBalance, team.fleet, room.gameState.marketShipPrice)

    const listing = makeListing(`${code}-${slot.slotIndex}-${Date.now()}`, slot.slotIndex, team, count, price)
    if (!room.gameState.auctionListings) room.gameState.auctionListings = []
    room.gameState.auctionListings.push(listing)
    room.lastActivity = Date.now()

    emitListings(room)
    console.log(`Listing ${listing.id} created in room ${code}`)
    scheduleAIBidEvaluation(room, code, listing.id)
  })

  // ── place-bid ───────────────────────────────────────────────────────────────
  safeOn(socket, 'place-bid', ({ roomCode, listingId, amount }) => {
    const p = playerInGame(socket, roomCode)
    if (!p) return
    const { code, room, slot } = p

    const listing = (room.gameState.auctionListings || []).find(l => l.id === listingId)
    if (!listing || listing.status !== 'open' || listing.sellerSlot === slot.slotIndex) return

    const bid = parseInt(amount) || 0
    if (bid < listing.askingPrice) return
    if (listing.topBid != null && bid <= listing.topBid) return

    const bidder = room.gameState.teams[slot.slotIndex]
    if (!bidder || bidder.bankBalance < bid) return

    applyBid(room, code, listing, slot.slotIndex, bid)
    console.log(`Bid on ${listingId} in room ${code}: ${bid}€ by slot ${slot.slotIndex}`)
    scheduleAIBidEvaluation(room, code, listingId)
  })

  // ── cancel-listing ───────────────────────────────────────────────────────────
  safeOn(socket, 'cancel-listing', ({ roomCode, listingId }) => {
    const p = playerInGame(socket, roomCode)
    if (!p) return
    const { code, room, slot } = p

    const listings = room.gameState.auctionListings || []
    const listing = listings.find(l => l.id === listingId)
    if (!listing || listing.status !== 'open' || listing.sellerSlot !== slot.slotIndex) return
    if (listing.topBid != null) return // bids placed — cannot cancel

    clearListingTimer(code, listingId)
    clearAIEvalTimer(code, listingId)
    const seller = room.gameState.teams[slot.slotIndex]
    if (seller) {
      seller.fleet += listing.ships
      seller.netWorth = berechneNetWorth(seller.bankBalance, seller.fleet, room.gameState.marketShipPrice)
    }
    room.gameState.auctionListings = listings.filter(l => l.id !== listingId)
    room.lastActivity = Date.now()

    emitListings(room)
    console.log(`Listing ${listingId} cancelled in room ${code}`)
  })

  // ── pass-listing ─────────────────────────────────────────────────────────────
  safeOn(socket, 'pass-listing', ({ roomCode, listingId }) => {
    const p = playerInGame(socket, roomCode)
    if (!p) return
    const { code, room, slot } = p

    const listing = (room.gameState.auctionListings || []).find(l => l.id === listingId)
    if (!listing || listing.status !== 'open' || listing.sellerSlot === slot.slotIndex) return
    // The current top bidder can't pass (it would end the auction in its own favour)
    if (listing.topBidderSlot === slot.slotIndex) {
      socket.emit('error', { code: 'TOP_BIDDER_CANNOT_PASS', message: 'You are the top bidder and cannot pass.' })
      return
    }

    if (!listing.passedBy.includes(slot.slotIndex)) listing.passedBy.push(slot.slotIndex)

    // End early only when every other eligible team has passed. Eligible =
    // connected human teams except the seller and the current top bidder
    // (AI teams don't pass; they bid on their own short reaction timer).
    const eligible = room.slots.filter(s =>
      !s.isAI && s.socketId && s.slotIndex !== listing.sellerSlot && s.slotIndex !== listing.topBidderSlot
    )
    if (eligible.length > 0 && eligible.every(s => listing.passedBy.includes(s.slotIndex))) {
      resolveListing(code, listingId)
      return
    }

    room.lastActivity = Date.now()
    emitListings(room)
  })
}
