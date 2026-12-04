// End screen "Learning Reflection": one sentence per learning objective of the
// paper (3.1), built from the actual game data. Pure function of the complete
// end state (phase 'ende': every team sees everything, see visibility.js);
// rendered by src/pages/EndPage.jsx, unit-tested in tests/reflection.test.js.
//
//   delays       1 Delays (Sterman, 1989): new ships fish only from the next
//                  round on; how many were ordered while the stock was falling
//   commons      2 Tragedy of the commons (Hardin, 1968): where the shared
//                  stock ended (same bands as the sustainability score)
//   cooperation  3 Cooperation & rules (Ostrom, 1999): whether a fishing
//                  agreement (agreement.js) was kept or broken, and how hard
//                  the fleets were used; without an agreement, the case for
//                  a shared, self-kept limit
//   own          4 Your own decisions (Kolb, 1984): rank, net worth and how
//                  the team's own catch per ship developed
import { GAME_CONFIG, istKollabiert } from './fishLogic.js'
import { rsKey } from './constants.js'
import { catchPerShip } from './stockSignal.js'
import { rankOf, ordinal } from './ranking.js'
import { finalStockRating, LEVEL_LABEL } from './sustainability.js'
import { shipCount } from './listingFormat.js'
import { agreementOutcome, agreementsOf, namesList, ruleText } from './agreement.js'

const NBSP = ' '
const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0)

// Status label of the commons card (also the colour key on the end screen):
// the same labels as the score card (LEVEL_LABEL, sustainability.js), plus
// "recovering" for a stock that collapsed during the game and grew back
export const COMMONS_LABEL = {
  ...LEVEL_LABEL, recovering: 'Collapsed, Then Recovering',
}

// gameState: complete end state; ownSlot: this screen's team (null: none)
// Returns null when no round was completed (nothing to reflect on).
export function reflection(gameState, ownSlot = null) {
  const verlauf = gameState.verlauf || []
  if (verlauf.length === 0) return null
  const teams = gameState.teams
  const maxFisch = gameState.params?.maxFishPopulation ?? GAME_CONFIG.maxFischbestand
  const startFisch = gameState.params?.startingFishStock ?? verlauf[0].fischbestand
  const endFisch = Math.max(0, gameState.fischbestand)
  const summaries = (entry) => teams.map((_, slot) => entry[rsKey(slot)]).filter(Boolean)

  // 1 Delays — verlauf[i].fischbestand is the stock the round-i decision saw
  let ordered = 0, orderedWhileFalling = 0
  verlauf.forEach((v, i) => {
    const n = summaries(v).reduce((sum, rs) => sum + (rs.actualOrder || 0), 0)
    ordered += n
    if (i > 0 && v.fischbestand < verlauf[i - 1].fischbestand) orderedWhileFalling += n
  })
  const delays = ordered === 0
    ? 'No team ordered new ships, yet every catch only showed in the stock one round later – what you saw was always last round’s result.'
    : `${shipCount(ordered)} ${ordered === 1 ? 'was' : 'were'} ordered in total, ${orderedWhileFalling === 0 ? 'none' : orderedWhileFalling} of them while the stock was already falling – and each one fished only from the next round on, when the stock was lower still.`

  // 2 Tragedy of the commons
  let kollapsRunde = null
  for (let i = 0; i < verlauf.length && kollapsRunde == null; i++) {
    const after = verlauf[i + 1]?.fischbestand ?? gameState.fischbestand
    if (istKollabiert(after, maxFisch)) kollapsRunde = verlauf[i].runde
  }
  const rating = finalStockRating(gameState.fischbestand, maxFisch)
  const score = rating.score
  const totalCatch = verlauf.reduce((sum, v) => sum + summaries(v).reduce((s, rs) => s + (rs.fang || 0), 0), 0)
  const band = !rating.collapsed && kollapsRunde != null ? 'recovering' : rating.level
  const commons = {
    collapsed: `Each team acted rationally for itself, yet together the teams pushed the stock below 1${NBSP}% of its capacity in round ${kollapsRunde}.`,
    recovering: `The stock fell below 1${NBSP}% of its capacity in round ${kollapsRunde} and only grew back slowly, to ${score}${NBSP}%.`,
    sustainable: `The stock ended at ${score}${NBSP}% of its capacity: together the teams took ${endFisch >= startFisch ? 'no more than' : 'only a little more than'} grew back.`,
    atRisk: `The stock ended at only ${score}${NBSP}% of its capacity: together the teams caught ${totalCatch.toLocaleString()}${NBSP}fish, more than grew back.`,
    unsustainable: `The stock ended at only ${score}${NBSP}% of its capacity: together the teams caught ${totalCatch.toLocaleString()}${NBSP}fish, more than grew back.`,
    critical: `The stock ended at only ${score}${NBSP}% of its capacity: together the teams caught ${totalCatch.toLocaleString()}${NBSP}fish, more than grew back.`,
  }[band]

  // 3 Cooperation & rules — share of all ships sent out (and to the deep sea)
  let fleet = 0, out = 0, deep = 0
  for (const v of verlauf) {
    for (const rs of summaries(v)) {
      fleet += rs.deployedShips || 0
      out += (rs.coastalShips || 0) + (rs.deepSeaShips || 0)
      deep += rs.deepSeaShips || 0
    }
  }
  const usage = `On average ${pct(out, fleet)}${NBSP}% of all ships went fishing each round, ${pct(deep, fleet)}${NBSP}% of them in the deep sea`
  const outcome = agreementOutcome(gameState)
  const nameOf = slot => teams[slot]?.name ?? `Team ${slot + 1}`
  let cooperation, cooperationStatus = null
  if (outcome) {
    const who = namesList(outcome.parties.map(nameOf))
    const rule = ruleText(outcome.limit)
    const k = outcome.roundsApplied
    cooperationStatus = outcome.kept ? 'Agreement kept' : 'Agreement broken'
    cooperation = outcome.kept
      ? `${who} agreed on ${rule} and kept it in all ${k} ${k === 1 ? 'round' : 'rounds'} it applied – a rule the teams made themselves held, although nothing enforced it. ${usage}.`
      : `${who} agreed on ${rule}; ${nameOf(outcome.firstBreak.slot)} broke it first in round ${outcome.firstBreak.runde}${outcome.firstBreak.byAI ? ' (while the AI played the team)' : ''}. Nothing enforced it: it held only as long as every party trusted the others. ${usage}.`
  } else if (agreementsOf(gameState).length > 0) {
    cooperation = `A fishing agreement was proposed, but it never applied to a round. ${usage}; a shared limit only helps if every team keeps it, and nothing in the game enforces it.`
  } else {
    cooperation = `${usage}; a shared limit only helps if every team keeps it, and nothing in the game enforces it.`
  }

  // 4 Your own decisions
  let own = null
  const team = Number.isInteger(ownSlot) ? teams[ownSlot] : null
  if (team) {
    const perShip = verlauf
      .map(v => ({ runde: v.runde, value: catchPerShip(v[rsKey(ownSlot)])?.total }))
      .filter(p => p.value != null)
    const head = `${team.name} finished ${ordinal(rankOf(team, teams))} of ${teams.length} with ${team.netWorth.toLocaleString()}${NBSP}€ net worth`
    const first = perShip[0], last = perShip.at(-1)
    own = perShip.length === 0 ? `${head} and never sent ships out to fish.`
      : perShip.length === 1 ? `${head}; its catch was ${first.value.toFixed(1)}${NBSP}fish per ship in round ${first.runde}.`
      : `${head}; its catch per ship went from ${first.value.toFixed(1)} in round ${first.runde} to ${last.value.toFixed(1)} in round ${last.runde}.`
  }

  return { delays, commons, commonsBand: band, cooperation, cooperationStatus, own }
}
