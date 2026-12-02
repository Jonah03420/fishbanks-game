// Round rules of the digital Fish Banks prototype — vgl. Abschnitt 4.3 der Arbeit.
//
// Pure round processing without I/O: no sockets, timers or logging, and no
// side effects on import. server/round.js wraps it (timers, AI listings, emits);
// scripts/simulate.mjs and the unit tests import it directly.
//
// processRoundState() mutates the game state passed to it (as the server did
// before) and keeps the exact order of all calculations and Math.random() calls,
// so seeded simulations stay byte-identical.
//
// Step order of one round:
//   1. settle listings still open (settleListing)
//   2. AI decisions
//   3. per team: emergency trades, allocation check, raw catch
//   4. catch cap (total catch ≤ stock)
//   5. per team: op costs, catch revenue (min-balance tracking), interest,
//      new orders
//   6. fish stock update (logistic growth, decimal)
//   7. market price
//   8. deliver this round's orders
//   9. net worth
//  10. history snapshot (verlauf) + top-level round data
//  Game end / next round: advanceRound() (after the server's AI listings).

import {
  berechneFischbestandExakt,
  erzeugeMarktereignis,
  berechneNetWorth,
  kiDecisionEasy,
  kiDecisionHard,
  korrigiereZonenzuteilung,
} from './fishLogic.js'

import { nwKey, rsKey, MAX_CATCH_PER_SHIP } from './constants.js'
import { aiRoundDecision } from './aiView.js'

// ─── Constants ────────────────────────────────────────────────────────────────

// History keys nw_<slot> / rs_<slot> and the max catch per ship (defined in
// constants.js, re-exported here)
export { nwKey, rsKey, MAX_CATCH_PER_SHIP }

export const NEGATIVE_INTEREST_RATE = 0.05                  // penalty if the minimum balance < 0
export const INSTANT_TRADE_LIMIT = 2                         // emergency buys AND distress sales per round
export const MARKET_PRICE_MIN = 150
export const MARKET_PRICE_MAX = 1500

// ─── Single rules ─────────────────────────────────────────────────────────────

// Emergency Buy (+50 %) / Distress Sale (−50 %) relative to the market price, rounded to 10 €.
export function emergencyPrices(marketShipPrice) {
  return {
    buy:  Math.round(marketShipPrice * 1.5 / 10) * 10,
    sell: Math.round(marketShipPrice * 0.5 / 10) * 10,
  }
}

// Raw (unrounded) catch of one zone: ships · max per ship · √(stock / capacity) · weather.
export function rawZoneCatch(ships, maxPerShip, stock, maxFish, weather) {
  const sqrtDensity = Math.sqrt(Math.max(0, stock) / maxFish)
  return ships * maxPerShip * sqrtDensity * weather
}

// Catch cap: if the rounded total would exceed the stock, all catches are
// scaled by factor = stock / raw total. Returns 1 when the cap doesn't apply.
export function catchCapFactor(rawCatches, stock) {
  const roundedTotal = rawCatches.reduce((sum, raw) => sum + Math.round(raw), 0)
  const rawTotal     = rawCatches.reduce((sum, raw) => sum + raw, 0)
  return roundedTotal > stock && rawTotal > 0 ? Math.max(0, stock) / rawTotal : 1
}

// Catch of one zone after the cap: rounded normally, rounded down when scaled
// (so the scaled sum stays ≤ stock).
export function cappedCatch(raw, factor) {
  return factor < 1 ? Math.floor(raw * factor) : Math.round(raw)
}

// Interest on the lowest balance of the round: +rate if ≥ 0, −5 % if negative.
export function interestOnMinBalance(minBalance, interestRate) {
  const effectiveRate = minBalance >= 0 ? interestRate : NEGATIVE_INTEREST_RATE
  return Math.round(minBalance * effectiveRate)
}

// New ship orders: at most ⌈fleet / 2⌉, none in the last round.
export function maxNewOrders(fleet, runde, maxRunden) {
  return runde >= maxRunden ? 0 : Math.ceil(fleet / 2)
}

// Market price after a round. With auction sales: 40 % old price + 60 % average
// price per ship (Σ lot prices / Σ ships). Without: −5 % if total fleet
// > 3.75 · teams, +5 % if < 2.25 · teams. Both rounded to 10 € and clamped to
// [150 €, 1,500 €].
export function nextMarketPrice(currentPrice, listingEvents, teams) {
  const auctionSales = (listingEvents || []).filter(e => e.erfolg)
  if (auctionSales.length > 0) {
    const totalRevenue   = auctionSales.reduce((s, e) => s + e.preis, 0)
    const totalShipsSold = auctionSales.reduce((s, e) => s + (e.ships || 1), 0)
    const avgPrice = totalRevenue / totalShipsSold
    return Math.max(MARKET_PRICE_MIN, Math.min(MARKET_PRICE_MAX, Math.round((currentPrice * 0.4 + avgPrice * 0.6) / 10) * 10))
  }
  let price = currentPrice
  const totalShips = teams.reduce((s, t) => s + t.fleet, 0)
  const numTeams   = teams.length
  if (totalShips > 3.75 * numTeams) price = Math.round(price * 0.95 / 10) * 10
  else if (totalShips < 2.25 * numTeams) price = Math.round(price * 1.05 / 10) * 10
  return Math.max(MARKET_PRICE_MIN, Math.min(MARKET_PRICE_MAX, price))
}

// Settles one open listing: sold to the top bidder if the bid reaches the
// asking price (the bid is the price of the whole lot), otherwise the ships go
// back to the seller. Records the result in gs.listingEvents / auctionHistory.
export function settleListing(gs, listing) {
  listing.timerEndsAt = null
  const seller = gs.teams[listing.sellerSlot]
  const buyer = listing.topBidderSlot != null ? gs.teams[listing.topBidderSlot] : null
  const qualifying = buyer != null
    && listing.topBid != null
    && listing.topBid >= listing.askingPrice

  if (!gs.listingEvents) gs.listingEvents = []

  if (qualifying) {
    seller.bankBalance += listing.topBid
    buyer.fleet += listing.ships
    buyer.bankBalance -= listing.topBid
    seller.netWorth = berechneNetWorth(seller.bankBalance, seller.fleet, gs.marketShipPrice)
    buyer.netWorth  = berechneNetWorth(buyer.bankBalance,  buyer.fleet,  gs.marketShipPrice)
    listing.status = 'sold'
    listing.resolution = { buyerName: buyer.name, price: listing.topBid }
    gs.listingEvents.push({ erfolg: true, sellerName: seller?.name || '?', kaeufer: buyer.name, preis: listing.topBid, ships: listing.ships })
    if (!gs.auctionHistory) gs.auctionHistory = []
    gs.auctionHistory.push({ runde: gs.runde, sellerName: seller?.name || '?', kaeufer: buyer.name, preis: listing.topBid, ships: listing.ships })
  } else {
    if (seller) {
      seller.fleet += listing.ships
      seller.netWorth = berechneNetWorth(seller.bankBalance, seller.fleet, gs.marketShipPrice)
    }
    listing.status = 'returned'
    listing.resolution = null
    gs.listingEvents.push({ erfolg: false, sellerName: seller?.name || '?', ships: listing.ships })
  }
}

// ─── Whole round ──────────────────────────────────────────────────────────────

// Processes one round on `gs`. `decisions` maps slot index → decision of each
// human team; AI decisions are added to it. Returns { isOver }.
export function processRoundState(gs, decisions) {
  const { params } = gs

  // Record pre-auction balances so per-team auction income/expense can be tracked
  const preAuctionBalances = gs.teams.map(t => t.bankBalance)

  // Settle any listings still open when the round fires — honor qualifying bids
  if (!gs.listingEvents) gs.listingEvents = []
  for (const listing of (gs.auctionListings || [])) {
    if (listing.status === 'open') settleListing(gs, listing)
  }
  gs.auctionListings = [] // fresh slate for the next round

  // Per-team auction deltas (positive = income from selling, stored by index)
  const teamAuctionIncome = gs.teams.map((t, i) => Math.max(0,  t.bankBalance - preAuctionBalances[i]))
  const teamAuctionSpent  = gs.teams.map((t, i) => Math.max(0, preAuctionBalances[i] - t.bankBalance))

  const wetterfaktor = erzeugeMarktereignis()
  let totalCatch = 0

  // AI decisions (on the same fleet the human teams allocated). Each AI team
  // decides on the same information as a human team (aiView.js): in 'full'
  // mode that is gs itself, with hidden stock its own catch-per-ship estimate
  // (plus the probe ship after rounds without a signal).
  for (let i = 0; i < gs.teams.length; i++) {
    const team = gs.teams[i]
    if (!team.istKI) continue
    const fn = team.aiDifficulty === 'hard' ? kiDecisionHard : kiDecisionEasy
    decisions[i] = aiRoundDecision(fn, gs, i, params)
  }

  // Reset per-round instant buy/sell counts
  for (const team of gs.teams) {
    team.instantBuyCount  = 0
    team.instantSellCount = 0
  }

  const aiShipPurchases = []
  // Fish stock is kept as a decimal internally (fischbestandExakt);
  // gs.fischbestand is only the rounded display value.
  const fischbestandVor = gs.fischbestandExakt ?? gs.fischbestand
  const plans = [] // per team: trades + allocation + raw catch (pass 1)

  for (let i = 0; i < gs.teams.length; i++) {
    const team = gs.teams[i]
    const dec  = decisions[i]
    if (!dec) continue

    // Emergency Buy / Distress Sale — vgl. Abschnitt 4.2 der Arbeit: guaranteed
    // trade outside the auction at +50 % / −50 % of the market price, at most
    // 2 buys AND 2 sales per team and round.
    const { buy: emergencyBuyPrice, sell: distressSalePrice } = emergencyPrices(gs.marketShipPrice)
    if (!team.instantBuyCount)  team.instantBuyCount  = 0
    if (!team.instantSellCount) team.instantSellCount = 0
    const toBuy  = Math.min(Math.max(0, dec.shipsToBuy  ?? 0), Math.max(0, INSTANT_TRADE_LIMIT - team.instantBuyCount))
    const toSell = Math.min(Math.min(Math.max(0, dec.shipsToSell ?? 0), team.fleet), Math.max(0, INSTANT_TRADE_LIMIT - team.instantSellCount))
    const quickBuyCost    = toBuy  * emergencyBuyPrice
    const quickSellIncome = toSell * distressSalePrice
    team.fleet  += toBuy - toSell
    team.auctionPurchases = toBuy
    team.bankBalance -= quickBuyCost
    team.bankBalance += quickSellIncome
    team.instantBuyCount  += toBuy
    team.instantSellCount += toSell

    if (team.istKI && toBuy > 0) {
      aiShipPurchases.push({ name: team.name, farbe: team.farbe, count: toBuy, price: emergencyBuyPrice })
    }

    // Balance after auctions and emergency trades = start of min-balance tracking
    // (interest). Not the displayed start balance, see roundSummary below.
    const balanceAfterTrades = team.bankBalance

    // Zone allocation check — harbor + coastal + deep must equal the fleet
    // (after emergency trades). Unallocated ships go to the harbor; an
    // over-allocation is cut from deep sea first, then coastal.
    const requested = {
      harbor:  Math.max(0, dec.harborShips  ?? 0),
      coastal: Math.max(0, dec.coastalShips ?? 0),
      deep:    Math.max(0, dec.deepSeaShips ?? 0),
    }
    const alloc = korrigiereZonenzuteilung(requested.harbor, requested.coastal, requested.deep, team.fleet)

    // Raw catch from the pre-round stock; capped below once all teams are known
    plans[i] = {
      team, dec, balanceAfterTrades, requested, alloc, quickBuyCost, quickSellIncome,
      coastalRaw: rawZoneCatch(alloc.coastal, MAX_CATCH_PER_SHIP.coastal, fischbestandVor, params.maxFishPopulation, wetterfaktor),
      deepRaw:    rawZoneCatch(alloc.deep,    MAX_CATCH_PER_SHIP.deep,    fischbestandVor, params.maxFishPopulation, wetterfaktor),
    }
  }

  // Catch cap — the total catch of a round can never exceed the fish stock
  const activePlans = plans.filter(Boolean)
  const catchFactor = catchCapFactor(activePlans.flatMap(pl => [pl.coastalRaw, pl.deepRaw]), fischbestandVor)

  for (let i = 0; i < gs.teams.length; i++) {
    const pl = plans[i]
    if (!pl) continue
    const { team, dec, balanceAfterTrades, requested, alloc, quickBuyCost, quickSellIncome } = pl
    let balance    = balanceAfterTrades
    let minBalance = balance
    const harbor  = alloc.harbor
    const coastal = alloc.coastal
    const deep    = alloc.deep

    // Operating costs per zone
    const opCosts = harbor  * params.harborCost
                  + coastal * params.coastalCost
                  + deep    * params.deepSeaCost
    balance   -= opCosts
    minBalance = Math.min(minBalance, balance)

    // Fish catch (capped) + revenue
    const coastalCatch = cappedCatch(pl.coastalRaw, catchFactor)
    const deepCatch    = cappedCatch(pl.deepRaw, catchFactor)
    const teamCatch    = coastalCatch + deepCatch
    const fishRevenue  = Math.round(teamCatch * params.fishPrice)
    balance           += fishRevenue
    totalCatch        += teamCatch

    team.letzterFang      = teamCatch
    team.harborShips      = harbor
    team.coastalShips     = coastal
    team.deepSeaShips     = deep
    team.ausgesandteBoote = coastal + deep

    // Interest on the minimum balance
    const zinsen = interestOnMinBalance(minBalance, params.interestRate)
    balance     += zinsen
    team.letzteZinsen = zinsen

    // New ship orders — paid now, delivered at the end of this round (below)
    const actualOrders = Math.min(Math.max(0, dec.newShipOrders ?? 0), maxNewOrders(team.fleet, gs.runde, gs.maxRunden))
    const orderCost    = actualOrders * params.newShipPrice
    balance           -= orderCost
    team.shipsInDelivery = actualOrders
    team.bankBalance     = balance

    // Round summary for the round result modal. startBalance is the balance
    // BEFORE the round-start auction settlement and the emergency trades, so
    // start + auction ± quick trades − op costs + fish + interest − orders
    // adds up exactly to finalBalance.
    team.roundSummary = {
      startBalance: preAuctionBalances[i],
      auctionSaleIncome: teamAuctionIncome[i] ?? 0,
      auctionBuyCost:    teamAuctionSpent[i]  ?? 0,
      quickBuyCost,
      quickSellIncome,
      opCosts,
      deployedShips: team.fleet,
      harborShips: harbor,
      coastalShips: coastal,
      deepSeaShips: deep,
      // Only set when the submitted allocation didn't match the fleet
      requestedAllocation: alloc.adjusted ? requested : null,
      coastalFang: coastalCatch,
      deepSeaFang: deepCatch,
      fang: teamCatch,
      // < 1 when the catch cap applied this round (same factor for every team)
      catchFactor,
      wetterfaktor,
      fishRevenue,
      minBalance,
      zinsen,
      actualOrder: actualOrders,
      orderCost,
      newShipPrice: params.newShipPrice,
      finalBalance: balance,
    }
  }

  // Fish stock — logistic growth after the total catch is removed
  gs.fischbestandExakt = berechneFischbestandExakt(fischbestandVor, totalCatch, params)
  gs.fischbestand      = Math.round(gs.fischbestandExakt)

  // Market price — vgl. Abschnitt 4.2 der Arbeit
  gs.marketShipPrice = nextMarketPrice(gs.marketShipPrice, gs.listingEvents, gs.teams)

  // Deliver this round's new ship orders, so ALL teams (human and AI) can
  // deploy them in the next round's decision
  const roundDeliveries = []
  for (const team of gs.teams) {
    const delivered = team.shipsInDelivery || 0
    if (delivered > 0) {
      roundDeliveries.push({ name: team.name, farbe: team.farbe, count: delivered })
    }
    if (team.roundSummary) team.roundSummary.deliveredShips = delivered
    team.fleet += delivered
    team.shipsInDelivery = 0
  }

  // Net worth for all teams
  for (const team of gs.teams) {
    team.netWorth = berechneNetWorth(team.bankBalance, team.fleet, gs.marketShipPrice)
  }

  // History snapshot. fischbestand = pre-round value (FishGraph / Fishery Data table).
  const verlaufEintrag = {
    runde: gs.runde,
    fischbestand: Math.round(fischbestandVor),
    gesamtFang: totalCatch,
    wetterfaktor,
    wachstum: Math.round(gs.fischbestandExakt - fischbestandVor + totalCatch),
    marketShipPrice: gs.marketShipPrice,
  }
  gs.teams.forEach((team, slot) => {
    verlaufEintrag[nwKey(slot)] = Math.round(team.netWorth)
    verlaufEintrag[rsKey(slot)] = team.roundSummary
  })
  gs.verlauf.push(verlaufEintrag)

  // Top-level round data for the round result modal
  gs.letzterWetterfaktor  = wetterfaktor
  gs.letzterGesamtFang    = totalCatch
  gs.letzteAuktionEvents  = []
  gs.letzteListingEvents  = gs.listingEvents || []
  gs.listingEvents        = []
  gs.roundDeliveries      = roundDeliveries
  gs.aiShipPurchases      = aiShipPurchases

  // Game end — always after the last round. A collapsed fishery does not end
  // the game early (collapse = stock < 1 % of capacity, shown on the dashboard).
  return { isOver: gs.runde >= gs.maxRunden }
}

// Moves the state to the next decision phase, or to the end of the game.
export function advanceRound(gs, isOver) {
  if (isOver) {
    gs.phase = 'ende'
  } else {
    gs.runde++
    gs.phase = 'entscheidung'
  }
}
