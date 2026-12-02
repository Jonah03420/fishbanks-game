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
    // Informationsasymmetrie-Schalter: konzipiert, aber nicht an die UI
    // angebunden — vgl. Abschnitt 4.4 (Ausblick) der Arbeit. Die Spielseite
    // wertet beide Flags bereits aus (Fischbestand/andere Fangergebnisse
    // ausblenden), sie sind hier aber fest auf "sichtbar" verdrahtet, da
    // validateSettings()/update-settings sie aktuell nicht entgegennimmt.
    showFishStock: true,
    showOtherCatches: true,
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
    params,
    ...(DEV_TOOLS ? { devTools: true } : {}), // client shows the dev button only then
  }
}
