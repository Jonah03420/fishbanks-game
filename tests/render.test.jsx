// Render smoke tests: GamePage and EndPage render real game states (produced
// by the round rules) without errors. Server-side rendering, so effects and
// socket listeners don't run.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import GamePage from '../src/pages/GamePage.jsx'
import EndPage from '../src/pages/EndPage.jsx'
import { processRoundState, advanceRound } from '../src/game/rules.js'
import { rankOf } from '../src/game/ranking.js'
import { makeState, makeTeam, decision } from './helpers.js'
import { teamView } from '../src/game/visibility.js'
import { buildRoundResult } from '../src/hooks/useGameSocket.js'
import ReportsTab from '../src/components/game/ReportsTab.jsx'
import FleetOverview from '../src/components/game/FleetOverview.jsx'
import RoundSummaryModal from '../src/components/game/RoundSummaryModal.jsx'

const fakeSocket = { on() {}, off() {}, emit() {}, connected: true }

// 6 teams with different strategies, so net worths and ranks differ
function playRounds(rounds) {
  const gs = makeState({ numTeams: 6, maxRunden: 20, teams: Array.from({ length: 6 }, (_, i) => makeTeam(i, { name: `Team ${i + 1}` })) })
  for (let r = 0; r < rounds; r++) {
    const decisions = Object.fromEntries(gs.teams.map((t, i) => [i, decision(i % 3, 0, t.fleet - (i % 3), { newShipOrders: i === 5 ? 1 : 0 })]))
    const { isOver } = processRoundState(gs, decisions)
    advanceRound(gs, isOver)
  }
  return gs
}

beforeAll(() => { vi.spyOn(Math, 'random').mockReturnValue(0.5) })
afterAll(() => { vi.restoreAllMocks() })

describe('GamePage', () => {
  it('renders a running 6-team game from server state', () => {
    const gs = playRounds(5)
    const html = renderToString(
      <GamePage gameState={{ ...gs, playerIndex: 2 }} setGameState={() => {}} socket={fakeSocket} mySlotIndex={2} roomCode="ABCD" />
    )
    expect(html).toContain('Fish Banks Game')
    expect(html).toContain('Team 3')         // my team (slot 2)
    expect(html).toContain('(You)')
    expect(html).not.toContain('DEV: fast-forward') // dev tools only with gameState.devTools
  })
  it('exposes the fish stock as a progressbar (value, min, max, label)', () => {
    const gs = playRounds(3)
    const html = renderToString(
      <GamePage gameState={{ ...gs, playerIndex: 0 }} setGameState={() => {}} socket={fakeSocket} mySlotIndex={0} roomCode="ABCD" />
    )
    const stock = Math.round(gs.fischbestand), max = gs.params?.maxFishPopulation ?? 6000
    const bar = html.match(/<div[^>]*aria-label="Fish stock [^"]*"[^>]*>/)?.[0]
    expect(bar).toBeTruthy()
    expect(bar).toContain('role="progressbar"')
    expect(bar).toContain(`aria-valuenow="${stock}"`)
    expect(bar).toContain('aria-valuemin="0"')
    expect(bar).toContain(`aria-valuemax="${max}"`)
    expect(bar).toContain(`aria-label="Fish stock ${stock.toLocaleString()} of ${max.toLocaleString()}"`)
  })
  it('shows the dev button only when the server enables dev tools', () => {
    const gs = playRounds(1)
    const html = renderToString(
      <GamePage gameState={{ ...gs, devTools: true }} setGameState={() => {}} socket={fakeSocket} mySlotIndex={0} roomCode="ABCD" />
    )
    expect(html).toContain('DEV: fast-forward')
  })
})

describe('round popup: talk to the other teams (learning objective 3)', () => {
  const popupFor = gs => renderToString(
    <RoundSummaryModal result={buildRoundResult(gs, null, gs.runde - 1)} mySlotIndex={0} params={gs.params} showOtherCatches maxFisch={6000} newShipPrice={300} onContinue={() => {}} />
  )
  it('shows the card every round when another team is played by a person', () => {
    const gs = playRounds(1)
    gs.teams.forEach((t, i) => { t.isRealHuman = i < 2; t.istKI = i >= 2 })
    expect(popupFor(gs)).toContain('Talk to the other teams')
    expect(popupFor(gs)).toContain('Could you agree on a limit for the deep sea?')
    for (let r = 0; r < 2; r++) { processRoundState(gs, Object.fromEntries(gs.teams.map((t, i) => [i, decision(0, t.fleet, 0)]))); advanceRound(gs, false) }
    expect(popupFor(gs)).toContain('Talk to the other teams')
  })
  it('no card when every other team is an AI', () => {
    const gs = playRounds(1)
    gs.teams.forEach((t, i) => { t.isRealHuman = i === 0; t.istKI = i !== 0 })
    expect(popupFor(gs)).not.toContain('Talk to the other teams')
  })
})

describe('empty states (0 completed rounds)', () => {
  it('Reports shows shadcn Empty for the charts and the fishery data', () => {
    const gs = playRounds(0)
    const html = renderToString(
      <ReportsTab gameState={{ ...gs, playerIndex: 0 }} activeSlot={0} roomCode="ABCD" showOtherCatches maxFisch={6000} selectedTeamForIncome={0} onSelectTeam={() => {}} />
    )
    expect(html.match(/data-slot="empty"/g)?.length).toBe(4) // stock history, fishery data, income, fish per ship
    expect(html).toContain('No data yet – complete the first round')
    expect(html).not.toContain('>CSV<') // nothing to export yet
  })
})

describe('EndPage', () => {
  it('renders the dashboard after the last round with real ranks', () => {
    const gs = playRounds(20)
    expect(gs.phase).toBe('ende')
    const html = renderToString(<EndPage gameState={{ ...gs, playerIndex: 0 }} onRestart={() => {}} />)
    expect(html).toContain('Leaderboard')
    // places ≥ 4 show their own rank (before: every place ≥ 4 showed "4.")
    const ranks = gs.teams.map(t => rankOf(t, gs.teams))
    expect(Math.max(...ranks)).toBeGreaterThan(4) // the scenario really has places 5/6
    // (server rendering puts <!-- --> between the number and the dot)
    const place = r => new RegExp(`>${r}(<!-- -->)?\\.<`)
    for (const r of ranks.filter(r => r > 3)) expect(html).toMatch(place(r))
    expect(ranks.filter(r => r > 3)).not.toContain(4) // here: ties → 1, 1, 3, 3, 5, 6
    expect(html).toMatch(/Rank (<!-- -->)?\d(<!-- -->)? \/ (<!-- -->)?6/)
  })

  // Host ended the game early (server/round.js endGameEarly)
  const endEarly = (gs, completedRounds) => ({ ...gs, runde: completedRounds, phase: 'ende', endedEarly: { completedRounds, maxRounds: gs.maxRunden }, playerIndex: 0 })
  const referenceOf = html => html.match(/Sustainable reference \(33%\)<\/div><div>(.*?)<\/div><div>(.*?)<\/div>/)?.slice(1)

  it('shows an early end and uses only the rounds played for the reference scenario', () => {
    const gs = playRounds(3)
    const html = renderToString(<EndPage gameState={endEarly(gs, 3)} onRestart={() => {}} />)
    expect(html).toContain('Ended early after round 3 of 20')
    expect(html).not.toContain('rounds played</p>')
    expect(html).toContain('Fish Stock &amp; Net Worth')
    const full = renderToString(<EndPage gameState={{ ...gs, phase: 'ende', playerIndex: 0 }} onRestart={() => {}} />)
    expect(referenceOf(html)).toBeTruthy()
    expect(referenceOf(html)).not.toEqual(referenceOf(full)) // 3 reference rounds, not 20
  })

  // The reflection card follows the score (was: "Sustainably Managed" whenever
  // the stock never collapsed, e.g. 1,261 fish = score 21 "Unsustainable");
  // since the level rename: the same label as the score card
  const badge = html => html.match(/data-reflection="2".*?data-reflection-status="true"[^>]*>(.*?)</)?.[1]
  const scoreLevel = html => html.match(/data-score-level="[^"]*"[^>]*>(.*?)</)?.[1]
  it('reflection card follows the sustainability score', () => {
    const gs = playRounds(20)
    const atEnd = fisch => renderToString(<EndPage gameState={{ ...gs, fischbestand: fisch, verlauf: gs.verlauf.map(v => ({ ...v, fischbestand: Math.max(v.fischbestand, 1000) })), playerIndex: 0 }} onRestart={() => {}} />)
    const low = atEnd(1261)
    expect(low).toContain('Unsustainable')
    expect(badge(low)).toBe('Unsustainable')
    const mid = atEnd(3000)
    expect(badge(mid)).toBe('At Risk')
    const high = atEnd(4500)
    expect(badge(high)).toBe('Sustainable')
    for (const html of [low, mid, high]) expect(badge(html)).toBe(scoreLevel(html))
    for (const old of ['Sustainably Managed', 'Stock at Risk', 'Overfished']) expect(low + mid + high).not.toContain(old)
  })

  // Key moments vs. final status: 4,000 → 2,913 without any big single
  // decline showed "Stock remained stable" next to "low" / "Stock at Risk"
  it('the stock trend key moment never says "stable" when the stock is at risk', () => {
    const gs = playRounds(10)
    const verlauf = gs.verlauf.map((v, i) => ({ ...v, fischbestand: 4000 - Math.round(i * 1087 / 10) }))
    const at = fisch => renderToString(<EndPage gameState={{ ...gs, fischbestand: fisch, verlauf, playerIndex: 0 }} onRestart={() => {}} />)
    const risk = at(2913)
    expect(badge(risk)).toBe('At Risk')
    expect(risk).not.toContain('Stock remained stable')
    expect(risk).toContain('data-trend="decline"')
    expect(risk).toMatch(/Steady decline: −1,087\u00a0fish over 10 rounds/)
    // lowest stock = the final stock after round 10 (was: the stock before round 10)
    expect(risk).toMatch(/After round (<!-- -->)?10(<!-- -->)?: only (<!-- -->)?2,913/)
    const ok = renderToString(<EndPage gameState={{ ...gs, fischbestand: 4100, verlauf: verlauf.map((v, i) => ({ ...v, fischbestand: 4000 - (i % 2) * 20 })), playerIndex: 0 }} onRestart={() => {}} />)
    expect(ok).toContain('Stock remained stable – no critical decline recorded')
  })

  // Largest Single Decline: before → after each round, the last round included
  // (was: only before-round values, labelled with the round after the drop)
  it('the largest single decline can be the last round and names the round of the drop', () => {
    const gs = playRounds(10)
    const verlauf = gs.verlauf.map(v => ({ ...v, fischbestand: 4000 }))
    const html = renderToString(<EndPage gameState={{ ...gs, fischbestand: 3200, verlauf, playerIndex: 0 }} onRestart={() => {}} />)
    expect(html).toContain('data-key-moment="decline"')
    expect(html).toMatch(/In round (<!-- -->)?10(<!-- -->)?: −(<!-- -->)?800(<!-- -->)?\u00a0fish/)
  })

  // Final Status had its own threshold (>= 50 % → "sustained"): 3,261 fish
  // showed "sustained" next to score 54 "At Risk" and "Stock at Risk"
  it('Final Status uses the same rating as the score and the reflection', () => {
    const gs = playRounds(10)
    const verlauf = gs.verlauf.map(v => ({ ...v, fischbestand: Math.max(v.fischbestand, 3300) }))
    const html = renderToString(<EndPage gameState={{ ...gs, fischbestand: 3261, verlauf, playerIndex: 0 }} onRestart={() => {}} />)
    expect(html).toContain('aria-label="Sustainability score 54 of 100"')
    expect(scoreLevel(html)).toBe('At Risk')
    expect(badge(html)).toBe('At Risk')
    expect(html).toContain('data-final-status="atRisk"')
    expect(html).toMatch(/3,261(<!-- -->)?\u00a0fish – (<!-- -->)?at risk/)
    expect(html).not.toMatch(/fish – (<!-- -->)?(sustained|low)/)
    const high = renderToString(<EndPage gameState={{ ...gs, fischbestand: 3700, verlauf, playerIndex: 0 }} onRestart={() => {}} />)
    expect(high).toMatch(/fish – (<!-- -->)?sustained/)
    expect(high).toContain('data-final-status="sustainable"')
    const gone = renderToString(<EndPage gameState={{ ...gs, fischbestand: 30, verlauf, playerIndex: 0 }} onRestart={() => {}} />)
    expect(gone).toContain('data-final-status="collapsed"')
    expect(gone).toMatch(/collapsed \(below 60/)
  })

  // The lowest score band is "Critical"; "Collapsed" only for the game's
  // collapse below 1 % of capacity (was: 900 of 6,000 fish = "collapsed")
  it('900 of 6,000 fish is "Critical", 50 of 6,000 is a real collapse', () => {
    const gs = playRounds(10)
    const verlauf = gs.verlauf.map((v, i) => ({ ...v, fischbestand: Math.max(1000, 3000 - i * 200) }))
    const at = fisch => renderToString(<EndPage gameState={{ ...gs, fischbestand: fisch, verlauf, playerIndex: 0, params: { ...gs.params, maxFishPopulation: 6000 } }} onRestart={() => {}} />)
    const critical = at(900)
    expect(scoreLevel(critical)).toBe('Critical')
    expect(badge(critical)).toBe('Critical')
    expect(critical).toContain('data-final-status="critical"')
    expect(critical).toMatch(/900(<!-- -->)?\u00a0fish – (<!-- -->)?critical/)
    expect(critical).not.toMatch(/collapsed|Collapsed/)
    const gone = at(50)
    expect(scoreLevel(gone)).toBe('Collapsed')
    expect(badge(gone)).toBe('Collapsed')
    expect(gone).toMatch(/50(<!-- -->)?\u00a0fish – (<!-- -->)?collapsed \(below 60\u00a0fish = 1 % of capacity\)/)
    expect(gone).toContain('Fish Stock Collapsed!')
  })

  it('does not crash with 0 completed rounds and shows a message instead of charts', () => {
    const gs = playRounds(0)
    const html = renderToString(<EndPage gameState={endEarly(gs, 0)} onRestart={() => {}} />)
    expect(html).toContain('Ended early before round 1 of 20 was completed')
    expect(html).toContain('No round was completed')
    expect(html).toContain('data-slot="empty"')
    expect(html).not.toContain('Net Worth Comparison')
    expect(html).not.toContain('NaN')
  })
})

// 'Original (hidden stock)' information mode: the screens get the team's view
// (teamView) with null for every hidden value. They must show "hidden" — never
// NaN, 0 or another made-up number — and must not crash.
describe("hidden-stock mode ('Original')", () => {
  function hiddenGame(rounds) {
    const gs = playRounds(rounds)
    gs.params = { ...gs.params, infoMode: 'hidden', showFishStock: false, showOtherCatches: false }
    return gs
  }
  const me = 2
  const noLeak = (html, gs) => {
    expect(html).not.toContain('NaN')
    expect(html).not.toContain('undefined')
    // the real stock is not on the screen (neither raw nor formatted)
    expect(html).not.toContain(`>${gs.fischbestand.toLocaleString()}<`)
    // other teams' balances are not on the screen
    for (const [i, t] of gs.teams.entries()) {
      if (i !== me) expect(html).not.toContain(`${t.bankBalance.toLocaleString()}\u00a0€`)
    }
  }

  it('GamePage (dashboard) shows "hidden" for stock, density, expected catch and other teams', () => {
    const gs = hiddenGame(5)
    const view = teamView(gs, me)
    const html = renderToString(
      <GamePage gameState={{ ...view, playerIndex: me }} setGameState={() => {}} socket={fakeSocket} mySlotIndex={me} roomCode="ABCD" />
    )
    expect(html).toContain('Hidden by instructor')
    // the stock placeholder carries no value: no progressbar, no data-dependent width
    expect(html).not.toContain('aria-label="Fish stock')
    const placeholder = html.match(/<div data-stock-placeholder[^>]*>/)?.[0]
    expect(placeholder).toBeTruthy()
    expect(placeholder).not.toMatch(/style=|aria-value/)
    expect(html).toContain('fish density hidden')
    expect(html).toContain('Your catch last round')
    expect(html).toContain('hidden')
    noLeak(html, gs)
  })

  it('Reports, Market and the round popup show only the own team and "hidden"', () => {
    const gs = hiddenGame(5)
    const view = { ...teamView(gs, me), playerIndex: me }
    const reports = renderToString(
      <ReportsTab gameState={view} activeSlot={me} showOtherCatches={false} maxFisch={6000} selectedTeamForIncome={0} onSelectTeam={() => {}} />
    )
    expect(reports).toContain('Hidden – the real stock is revealed at the end of the game')
    expect(reports).toContain('hidden until the end of the game')
    expect(reports).toContain('Team 3')
    expect(reports).not.toContain('Team 1<')
    noLeak(reports, gs)

    const market = renderToString(
      <FleetOverview teams={view.teams} activeSlot={me} marketShipPrice={view.marketShipPrice} />
    )
    expect(market).toContain('hidden')
    noLeak(market, gs)

    const result = buildRoundResult(view, null, view.runde - 1)
    expect(result.stockHidden).toBe(true)
    expect(result.gesamtFang).toBeNull()
    expect(result.fischDelta).toBeNull()
    const popup = renderToString(
      <RoundSummaryModal result={result} mySlotIndex={me} params={view.params} showOtherCatches={false} maxFisch={6000} newShipPrice={300} onContinue={() => {}} />
    )
    expect(popup).toContain('Your catch per ship')
    expect(popup).not.toContain('Warning:') // no "below 40 %" warning from a hidden stock
    expect(popup).not.toContain('Team 1<')
    noLeak(popup, gs)
  })

  it('EndPage reveals the real stock and shows the debriefing chart', () => {
    const gs = hiddenGame(20)
    expect(gs.phase).toBe('ende')
    const view = teamView(gs, me)
    expect(view).toBe(gs) // the end state is sent in full
    const html = renderToString(<EndPage gameState={{ ...view, playerIndex: me }} onRestart={() => {}} />)
    expect(html).toContain('This Was the Real Stock')
    expect(html).toContain('Original mode: the stock was hidden')
    expect(html).toContain(`${Math.max(0, gs.fischbestand).toLocaleString()}`)
  })
})
