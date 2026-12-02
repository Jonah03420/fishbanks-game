// Reports → Fishery Data: rows/columns of the data table and the CSV export
// (src/lib/fisheryData.js). In the 'Original (hidden stock)' mode the CSV must
// contain only what teamView() gives this team.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { fisheryCsv, fisheryCsvFilename, fisheryColumns, fisheryRows } from '../src/lib/fisheryData.js'
import { teamView } from '../src/game/visibility.js'
import { processRoundState, advanceRound, rsKey } from '../src/game/rules.js'
import { makeState, makeTeam, decision } from './helpers.js'

beforeAll(() => { vi.spyOn(Math, 'random').mockReturnValue(0.5) })
afterAll(() => { vi.restoreAllMocks() })

function playedGame({ infoMode, rounds = 4 } = {}) {
  const gs = makeState({ numTeams: 4, teams: Array.from({ length: 4 }, (_, i) => makeTeam(i)) })
  if (infoMode) gs.params = { ...gs.params, infoMode }
  for (let r = 0; r < rounds; r++) {
    const decisions = { 0: decision(0, 1, 2), 1: decision(1, 2, 0), 2: decision(0, 0, 3), 3: decision(0, 3, 0) }
    const { isOver } = processRoundState(gs, decisions)
    advanceRound(gs, isOver)
  }
  return gs
}

const parse = csv => csv.replace(/^\uFEFF/, '').trimEnd().split('\r\n').map(l => l.split(','))
const me = 2

describe('fishery CSV', () => {
  it('full mode: UTF-8 BOM, comma separator, raw numbers, start row and every round', () => {
    const gs = playedGame({ rounds: 4 })
    const csv = fisheryCsv(teamView(gs, me), me)
    expect(csv.charCodeAt(0)).toBe(0xFEFF)
    expect(csv.endsWith('\r\n')).toBe(true)
    const [head, ...rows] = parse(csv)
    expect(head).toEqual(['Round', 'Fish Stock', 'Total Catch', 'Growth', 'Ship Price (€)', 'Your Catch', 'Your Catch/Ship'])
    expect(rows).toHaveLength(1 + 4)
    expect(rows[0]).toEqual(['0', String(gs.params.startingFishStock), '', '', '', '', ''])
    gs.verlauf.forEach((v, i) => {
      const r = rows[i + 1]
      const rs = v[rsKey(me)]
      expect(r[0]).toBe(String(v.runde))
      expect(r[1]).toBe(String(v.fischbestand))
      expect(r[2]).toBe(String(v.gesamtFang))
      const after = gs.verlauf[i + 1]?.fischbestand ?? gs.fischbestand
      expect(Number(r[3])).toBe(after - v.fischbestand + v.gesamtFang)
      expect(r[4]).toBe(String(v.marketShipPrice))
      expect(r[5]).toBe(String(rs.fang))
      expect(Number(r[6])).toBeCloseTo(rs.fang / (rs.coastalShips + rs.deepSeaShips), 2)
    })
    // raw numbers: no thousands separators, units or spaces
    for (const r of rows) for (const cell of r) expect(cell).toMatch(/^-?\d*(\.\d+)?$/)
  })

  it("hidden mode: only the round, the public price and the team's own catch", () => {
    const gs = playedGame({ infoMode: 'hidden', rounds: 4 })
    const view = teamView(gs, me)
    const csv = fisheryCsv(view, me)
    const [head, ...rows] = parse(csv)
    expect(head).toEqual(['Round', 'Ship Price (€)', 'Your Catch', 'Your Catch/Ship'])
    expect(rows).toHaveLength(4) // no "Start" row: it only holds the hidden starting stock
    gs.verlauf.forEach((v, i) => {
      expect(rows[i]).toEqual([String(v.runde), String(v.marketShipPrice), String(v[rsKey(me)].fang), expect.any(String)])
    })
    // nothing of the stock or of other teams leaks
    const values = new Set(rows.flatMap(r => r.slice(1)))
    for (const v of gs.verlauf) {
      expect(values.has(String(v.fischbestand))).toBe(false)
      expect(values.has(String(v.gesamtFang))).toBe(false)
    }
    expect(values.has(String(gs.fischbestand))).toBe(false)
    expect(csv).not.toMatch(/Stock|Total Catch|Growth/)
    // the other teams' catches differ from mine in this scenario, and are absent
    for (const slot of [0, 1, 3]) {
      const theirs = gs.verlauf.map(v => String(v[rsKey(slot)].fang))
      const mine = gs.verlauf.map(v => String(v[rsKey(me)].fang))
      expect(theirs).not.toEqual(mine)
      expect(rows.map(r => r[2])).toEqual(mine)
    }
  })

  it('hidden mode is decided by the view: a hidden view never yields stock columns', () => {
    const gs = playedGame({ infoMode: 'hidden', rounds: 2 })
    const view = teamView(gs, me)
    expect(fisheryColumns(view, me).map(c => c.id)).toEqual(['runde', 'shipPrice', 'ownCatch', 'ownPerShip'])
    for (const row of fisheryRows(view, me)) {
      expect(row.stock).toBeUndefined()
      expect(row.totalCatch).toBeUndefined()
      expect(row.growth).toBeUndefined()
    }
  })

  it('without a team slot there are no own columns; no rounds → header only', () => {
    const gs = playedGame({ rounds: 1 })
    expect(parse(fisheryCsv(gs, null))[0]).toEqual(['Round', 'Fish Stock', 'Total Catch', 'Growth', 'Ship Price (€)'])
    const empty = makeState()
    expect(parse(fisheryCsv(empty, 0))).toHaveLength(1)
  })

  it('filename: fishbanks-<ROOM>-round-<N>.csv with the last completed round', () => {
    const gs = playedGame({ rounds: 3 })
    expect(fisheryCsvFilename('ABCD', gs)).toBe('fishbanks-ABCD-round-3.csv')
    expect(fisheryCsvFilename('ABCD', makeState())).toBe('fishbanks-ABCD-round-0.csv')
  })
})
