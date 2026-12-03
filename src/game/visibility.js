// What one team gets to SEE of the game. Every piece of game state the server
// sends to a team (game-started, round-complete, game-ended, rejoined,
// listings-updated, room-updated) passes through teamView() — see server/io.js.
// It must not modify `gameState`: it returns a filtered copy.
//
// Two information modes, chosen by the host in the lobby (room setting
// infoMode, copied to gameState.params.infoMode by server/gameState.js):
//
//   'full'   (default) every team sees everything: fish stock, history,
//            all teams' fleets, balances and catches. teamView() returns the
//            game state unchanged (same object).
//   'hidden' "Original (hidden stock)", as in the MIT board game: during the
//            game a team does NOT see the fish stock, the density, the total
//            catch, the natural growth or the weather. Its only signal of the
//            stock is its OWN catch per ship in past rounds. Other teams'
//            fleets (and zone allocation) stay visible; their catches,
//            balances, interest and net worth are hidden.
//            Fishing agreements (agreement.js): kept / broken per party only,
//            the number of deep-sea ships is null.
//
// Hidden values are replaced by null (never by a made-up number); the client
// shows "hidden" for them. Once the game is over (phase 'ende') every team
// sees the complete state again, for the debriefing on the end screen.

import { nwKey, rsKey } from './constants.js'
import { hiddenAgreements } from './agreement.js'

export const INFO_MODES = ['full', 'hidden']

// true while hidden-stock rules apply to the given game state
export function isHiddenInfo(gameState) {
  return gameState?.params?.infoMode === 'hidden' && gameState.phase !== 'ende'
}

// Fields of ANOTHER team that are hidden in 'hidden' mode
const OTHER_TEAM_HIDDEN = ['bankBalance', 'netWorth', 'letzterFang', 'letzteZinsen', 'roundSummary']

// Own round summary without the values that would reveal the stock exactly:
// the weather factor (catch per ship ÷ weather = √density) and the catch-cap
// factor (< 1 only when the catch hit the remaining stock).
function ownRoundSummary(rs) {
  if (!rs) return rs
  return { ...rs, wetterfaktor: null, catchFactor: null }
}

// One history entry as team `slot` sees it (whitelist: only the round, the
// public market price and the team's own data are kept)
function historyEntry(entry, slot, numTeams) {
  const out = {
    runde: entry.runde,
    fischbestand: null,
    gesamtFang: null,
    wetterfaktor: null,
    wachstum: null,
    marketShipPrice: entry.marketShipPrice,
  }
  for (let i = 0; i < numTeams; i++) {
    out[nwKey(i)] = i === slot ? entry[nwKey(i)] : null
    out[rsKey(i)] = i === slot ? ownRoundSummary(entry[rsKey(i)]) : null
  }
  return out
}

// gameState: the server's game state of the room; slotIndex: the team's slot.
export function teamView(gameState, slotIndex) {
  // Every call site must say WHICH team is looking
  if (!Number.isInteger(slotIndex)) throw new TypeError(`teamView: slot index expected, got ${slotIndex}`)
  if (!isHiddenInfo(gameState)) return gameState

  const numTeams = gameState.teams.length
  return {
    ...gameState,
    fischbestand: null,
    fischbestandExakt: null,
    letzterGesamtFang: null,
    letzterWetterfaktor: null,
    params: { ...gameState.params, startingFishStock: null },
    teams: gameState.teams.map((team, i) => {
      if (i === slotIndex) return { ...team, roundSummary: ownRoundSummary(team.roundSummary) }
      const other = { ...team }
      for (const key of OTHER_TEAM_HIDDEN) other[key] = null
      return other
    }),
    verlauf: gameState.verlauf.map(entry => historyEntry(entry, slotIndex, numTeams)),
    ...(gameState.agreements ? { agreements: hiddenAgreements(gameState.agreements) } : {}),
  }
}

// Room settings as sent to clients (server/rooms.js sanitizeRoom): in 'hidden'
// mode the starting stock is not sent, since it IS the stock of round 1.
export function settingsView(settings) {
  if (settings?.infoMode !== 'hidden') return settings
  return { ...settings, startingFish: null }
}
