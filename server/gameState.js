// Initial game state of a room when the host starts the game.
import { DEV_TOOLS, SLOT_COLOR_EMOJI } from './config.js'

export function initGameState(room) {
  const s = room.settings

  const params = {
    fishPrice: s.fishPrice,
    newShipPrice: s.newShipPrice,
    interestRate: s.interestRate,
    harborCost: s.operatingCosts.harbor,
    coastalCost: s.operatingCosts.coastal,
    deepSeaCost: s.operatingCosts.deepSea,
    maxFishPopulation: s.maxFishPopulation,
    startingFishStock: s.startingFish,
    fishReproductionRate: s.reproductionRate,
    // Information mode chosen by the host in the lobby ('full' | 'hidden'),
    // applied by teamView() in src/game/visibility.js. The two display flags
    // follow from it (the game screen reads them).
    infoMode: s.infoMode,
    showFishStock: s.infoMode !== 'hidden',
    showOtherCatches: s.infoMode !== 'hidden',
  }

  const teams = room.slots.map((slot, idx) => ({
    id: idx + 1,
    name: slot.name,
    farbe: SLOT_COLOR_EMOJI[slot.color] || '⚪',
    fleet: s.startingFleet,
    bankBalance: s.startingBalance,
    netWorth: s.startingBalance + s.startingFleet * s.auctionPrice,
    ausgesandteBoote: 0,
    harborShips: 0,
    coastalShips: 0,
    deepSeaShips: 0,
    letzterFang: 0,
    letzteZinsen: 0,
    shipsInDelivery: 0,
    auctionPurchases: 0,
    istKI: slot.isAI,
    aiDifficulty: slot.isAI ? s.aiDifficulty : null,
    isRealHuman: !slot.isAI,
    instantBuyCount: 0,
    instantSellCount: 0,
  }))

  return {
    runde: 1,
    fischbestand: Math.round(s.startingFish),   // display value (rounded)
    fischbestandExakt: s.startingFish,         // internal decimal stock
    phase: 'entscheidung',
    maxRunden: s.maxRounds,
    schwierigkeitsgrad: s.aiDifficulty,
    marketShipPrice: s.auctionPrice,
    auctionHistory: [],
    pendingAuctionOffers: [],
    auctionListings: [],
    listingEvents: [],
    teams,
    verlauf: [],
    // Non-binding fishing agreements (src/game/agreement.js): shown and
    // monitored, never read by the round rules
    agreements: [],
    agreementRev: 0,
    params,
    ...(DEV_TOOLS ? { devTools: true } : {}), // client shows the dev button only then
  }
}
