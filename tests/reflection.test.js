// End screen "Learning Reflection" (src/game/reflection.js): one sentence per
// learning objective of the paper (3.1), from the real game data.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { processRoundState, advanceRound } from '../src/game/rules.js'
import { reflection } from '../src/game/reflection.js'
import { makeState, makeTeam, decision } from './helpers.js'

beforeAll(() => { vi.spyOn(Math, 'random').mockReturnValue(0.5) })
afterAll(() => { vi.restoreAllMocks() })

// rounds: per round a function team → decision
function play(rounds, decide) {
  const gs = makeState({ numTeams: 3, maxRunden: rounds, teams: Array.from({ length: 3 }, (_, i) => makeTeam(i)) })
  for (let r = 0; r < rounds; r++) {
    const { isOver } = processRoundState(gs, Object.fromEntries(gs.teams.map((t, i) => [i, decide(t, r)])))
    advanceRound(gs, isOver)
  }
  return gs
}

describe('reflection', () => {
  it('is null when no round was completed', () => {
    expect(reflection(makeState({ numTeams: 3 }), 0)).toBeNull()
  })

  it('counts ship orders and the ones placed while the stock was falling', () => {
    // all deep sea, everyone orders 1 ship in rounds 1 and 3 (round 3: stock already falling)
    const gs = play(4, (t, r) => decision(0, 0, t.fleet, { newShipOrders: r === 0 || r === 2 ? 1 : 0 }))
    const ref = reflection(gs, 0)
    expect(ref.delays).toMatch(/^6\u00a0ships were ordered in total, 3 of them while the stock was already falling/)
  })

  it('no orders: a sentence about the one-round lag instead', () => {
    const ref = reflection(play(2, t => decision(t.fleet, 0, 0)), 0)
    expect(ref.delays).toMatch(/^No team ordered new ships/)
  })

  it('commons: sustainable when nobody fishes, overfished after heavy fishing', () => {
    const calm = reflection(play(3, t => decision(t.fleet, 0, 0)), 0)
    expect(calm.commonsBand).toBe('sustainable')
    expect(calm.commons).toMatch(/no more than grew back/)
    const heavy = reflection(play(10, t => decision(0, 0, t.fleet, { newShipOrders: 2 })), 0)
    expect(['collapsed', 'recovering', 'critical', 'unsustainable', 'atRisk']).toContain(heavy.commonsBand)
    expect(heavy.commons).toMatch(/\d/)
  })

  it('cooperation: share of ships sent out and in the deep sea', () => {
    // 3 ships each: 1 harbor, 1 coastal, 1 deep → 67 % out, 33 % deep sea
    const ref = reflection(play(2, () => decision(1, 1, 1)), 0)
    expect(ref.cooperation).toMatch(/^On average 67\u00a0% of all ships went fishing each round, 33\u00a0% of them in the deep sea/)
  })

  it('own decisions: rank, net worth and catch per ship of the own team', () => {
    const gs = play(3, t => decision(0, t.fleet, 0))
    const ref = reflection(gs, 1)
    expect(ref.own).toMatch(/^Team 2 finished 1st of 3 with [\d,]+\u00a0€ net worth; its catch per ship went from \d+\.\d in round 1 to \d+\.\d in round 3\.$/)
    expect(reflection(gs, null).own).toBeNull()
    const idle = reflection(play(2, t => decision(t.fleet, 0, 0)), 0)
    expect(idle.own).toMatch(/never sent ships out to fish\.$/)
  })
})
