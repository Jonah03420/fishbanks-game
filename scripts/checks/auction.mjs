// Socket-level checks for auction rules (step 3a-2b, item 13 + auction leftovers).
// usage: node scripts/checks/auction.mjs [repoDir]
// Rooms are all-human (numTeams = players) so no AI bids interfere.
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { startServer, wait, sleep, makeChecker, setupRoom, startGame, REPO } from './lib.mjs'

const srv = await startServer()
const { check, finish } = makeChecker()

async function game(nPlayers) {
  const { code, players } = await setupRoom(srv.url, { guests: nPlayers - 1, numTeams: nPlayers })
  await startGame(code, players)
  return { code, players }
}

// Seller (slot 0) lists ships; resolves with the new listing (+ serverNow)
async function list(code, seller, ships = 1, askingPrice = 300) {
  const upd = wait(seller.sock, 'listings-updated')
  seller.sock.emit('create-listing', { roomCode: code, ships, askingPrice })
  const d = await upd
  return { listing: d.listings.at(-1), serverNow: d.serverNow }
}

// Emits an action and returns the listing from the LAST update within 400 ms
// (earlier broadcasts of a previous action may still be in flight).
async function act(code, p, ev, listingId, amount) {
  await sleep(100)
  let last = null
  const h = d => { last = d }
  p.sock.on('listings-updated', h)
  p.sock.emit(ev, { roomCode: code, listingId, amount })
  await sleep(400)
  p.sock.off('listings-updated', h)
  return last?.listings.find(l => l.id === listingId) ?? null
}

// 1. Top bidder cannot pass; others passing ends the auction early (3 players)
{
  const { code, players: [s, a, b] } = await game(3)
  const { listing } = await list(code, s)
  await act(code, a, 'place-bid', listing.id, 300)
  const errP = wait(a.sock, 'error', 600)
  a.sock.emit('pass-listing', { roomCode: code, listingId: listing.id })
  const err = await errP
  check('1a top bidder cannot pass', err?.code === 'TOP_BIDDER_CANNOT_PASS', JSON.stringify(err))
  const after = await act(code, b, 'pass-listing', listing.id)
  check('1b all other eligible teams passed → ends early, sold to top bidder', after?.status === 'sold' && after.resolution?.buyerName === 'Guest1', after?.status)
  for (const p of [s, a, b]) p.sock.disconnect()
}

// 2. Early end needs ALL other eligible teams; a new top bidder changes who is eligible (4 players)
{
  const { code, players: [s, a, b, c] } = await game(4)
  const { listing } = await list(code, s)
  await act(code, a, 'place-bid', listing.id, 300)
  let l = await act(code, b, 'pass-listing', listing.id)
  check('2a one pass of two eligible teams does not end the auction', l?.status === 'open')
  l = await act(code, c, 'place-bid', listing.id, 320)
  check('2b new bid: C is top bidder', l?.topBidderSlot === c.slotIndex)
  l = await act(code, a, 'pass-listing', listing.id)
  check('2c outbid A passes → B and A passed → ends, sold to C', l?.status === 'sold' && l.resolution?.buyerName === 'Guest3', l?.status)
  for (const p of [s, a, b, c]) p.sock.disconnect()
}

// 3. A team that passed and then bids is back in (its pass no longer counts)
{
  const { code, players: [s, a, b, c] } = await game(4)
  const { listing } = await list(code, s)
  await act(code, b, 'pass-listing', listing.id)
  let l = await act(code, b, 'place-bid', listing.id, 300)
  check('3a bidding removes the earlier pass', l?.topBidderSlot === b.slotIndex && !l.passedBy.includes(b.slotIndex))
  l = await act(code, a, 'pass-listing', listing.id)
  check('3b still open while C has not passed', l?.status === 'open')
  l = await act(code, c, 'pass-listing', listing.id)
  check('3c ends when A and C passed → sold to B', l?.status === 'sold' && l.resolution?.buyerName === 'Guest2')
  for (const p of [s, a, b, c]) p.sock.disconnect()
}

// 4. No bids: all non-seller teams pass → returned to seller
{
  const { code, players: [s, a, b] } = await game(3)
  const { listing } = await list(code, s)
  await act(code, a, 'pass-listing', listing.id)
  const l = await act(code, b, 'pass-listing', listing.id)
  check('4 no bids + everyone passed → returned', l?.status === 'returned')
  for (const p of [s, a, b]) p.sock.disconnect()
}

// 5. Server-authoritative countdown: absolute end time + server clock, 20 s
{
  const { code, players: [s, a] } = await game(2)
  const { listing } = await list(code, s)
  const upd = wait(s.sock, 'listings-updated')
  a.sock.emit('place-bid', { roomCode: code, listingId: listing.id, amount: 300 })
  const d = await upd
  const l = d.listings.find(x => x.id === listing.id)
  const remaining = l.timerEndsAt - d.serverNow
  check('5a listings-updated carries serverNow', typeof d.serverNow === 'number')
  check('5b timerEndsAt − serverNow ≈ 20 s', remaining > 19000 && remaining <= 20000, `${remaining} ms`)
  check('5c duration sent with the listing', l.timerDurationMs === 20000)
  // 2 players: seller + top bidder, nobody else can pass → only the timer ends it
  const resolved = await new Promise(r => {
    const h = x => { const y = x.listings.find(q => q.id === listing.id); if (y && y.status !== 'open') { s.sock.off('listings-updated', h); r({ y, at: x.serverNow }) } }
    s.sock.on('listings-updated', h)
    setTimeout(() => r(null), 22000)
  })
  const delta = resolved ? resolved.at - l.timerEndsAt : null
  check('5d auction ends by the server timer at timerEndsAt', resolved?.y.status === 'sold' && Math.abs(delta) < 300, `Δ ${delta} ms`)
  s.sock.disconnect(); a.sock.disconnect()
}

// 7. A sale is in the auction history right away (same update that reports it sold)
{
  const { code, players: [s, a, b] } = await game(3)
  const { listing } = await list(code, s, 2, 500)
  await act(code, a, 'place-bid', listing.id, 640)
  const soldUpdate = new Promise(r => {
    const h = d => { if (d.listings.find(l => l.id === listing.id)?.status === 'sold') { b.sock.off('listings-updated', h); r(d) } }
    b.sock.on('listings-updated', h)
    setTimeout(() => r(null), 2000)
  })
  b.sock.emit('pass-listing', { roomCode: code, listingId: listing.id })
  const d = await soldUpdate
  const last = d?.auctionHistory?.at(-1)
  check('7a listings-updated carries the auction history', Array.isArray(d?.auctionHistory), d && Object.keys(d).join(','))
  check('7b the sale is in it immediately', last?.kaeufer === 'Guest1' && last.preis === 640 && last.ships === 2 && last.runde === 1, JSON.stringify(last))
  for (const p of [s, a, b]) p.sock.disconnect()
}

// 6. Leftover: AI values a multi-ship listing per ship
{
  const FL = await import(pathToFileURL(path.join(REPO, 'src/game/fishLogic.js')).href)
  const team = { aiDifficulty: 'hard', fleet: 3, bankBalance: 50000 }
  const gs = { fischbestand: 5000, runde: 2, maxRunden: 20, marketShipPrice: 500 }
  const mk = (ships, askingPrice) => ({ status: 'open', ships, askingPrice, topBid: null })
  const one = FL.kiAuctionBidDecision(team, mk(1, 400), gs, {})
  const three = FL.kiAuctionBidDecision(team, mk(3, 1200), gs, {})
  const threeTooHigh = FL.kiAuctionBidDecision(team, mk(3, 2500), gs, {})
  check('6a AI bids on a 3-ship lot priced at 400 €/ship', three === 1209, `bid ${three}`)
  check('6b AI rejects a 3-ship lot above its per-ship ceiling', threeTooHigh === null, `bid ${threeTooHigh}`)
  check('6c single-ship valuation unchanged (asking − 1 + step 10)', one === 409, `bid ${one}`)
  check('6d AI does not exceed its fleet cap with a lot', FL.kiAuctionBidDecision({ ...team, fleet: 8 }, mk(3, 900), gs, {}) === null)
}

check('server alive', srv.alive())
srv.proc.kill()
process.exit(finish() ? 1 : 0)
