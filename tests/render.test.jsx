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
  it('shows the dev button only when the server enables dev tools', () => {
    const gs = playRounds(1)
    const html = renderToString(
      <GamePage gameState={{ ...gs, devTools: true }} setGameState={() => {}} socket={fakeSocket} mySlotIndex={0} roomCode="ABCD" />
    )
    expect(html).toContain('DEV: fast-forward')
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
})
