// Test helpers: a game state shaped like server/gameState.js initGameState() with the
// default parameters (GAME_CONFIG), and simple decisions.
import { GAME_CONFIG } from '../src/game/fishLogic.js'

export function makeTeam(i, overrides = {}) {
  const fleet = overrides.fleet ?? GAME_CONFIG.initialBoote
  const bankBalance = overrides.bankBalance ?? GAME_CONFIG.startGuthaben
  return {
    id: i + 1,
    name: `Team ${i + 1}`,
    farbe: '🔴',
    fleet,
    bankBalance,
    netWorth: bankBalance + fleet * GAME_CONFIG.auctionPreis,
    shipsInDelivery: 0,
    istKI: false,
    aiDifficulty: null,
    instantBuyCount: 0,
    instantSellCount: 0,
    ...overrides,
  }
}

export function makeState({ numTeams = 4, stock = GAME_CONFIG.startFischbestand, runde = 1, maxRunden = 20, marketShipPrice = GAME_CONFIG.auctionPreis, teams } = {}) {
  return {
    runde,
    fischbestand: Math.round(stock),
    fischbestandExakt: stock,
    phase: 'entscheidung',
    maxRunden,
    marketShipPrice,
    auctionHistory: [],
    auctionListings: [],
    listingEvents: [],
    teams: teams ?? Array.from({ length: numTeams }, (_, i) => makeTeam(i)),
    verlauf: [],
    params: {
      fishPrice: GAME_CONFIG.fischPreis,
      newShipPrice: GAME_CONFIG.bootKosten,
      interestRate: GAME_CONFIG.zinsRate,
      harborCost: GAME_CONFIG.harborCost,
      coastalCost: GAME_CONFIG.coastalCost,
      deepSeaCost: GAME_CONFIG.deepSeaCost,
      maxFishPopulation: GAME_CONFIG.maxFischbestand,
      startingFishStock: GAME_CONFIG.startFischbestand,
      fishReproductionRate: GAME_CONFIG.wachstumsRate,
      showFishStock: true,
      showOtherCatches: true,
    },
  }
}

export const decision = (harborShips = 0, coastalShips = 0, deepSeaShips = 0, extra = {}) => ({
  harborShips, coastalShips, deepSeaShips, shipsToBuy: 0, shipsToSell: 0, newShipOrders: 0, ...extra,
})

// Same decision for every team
export const allTeams = (gs, dec) => Object.fromEntries(gs.teams.map((_, i) => [i, { ...dec }]))
