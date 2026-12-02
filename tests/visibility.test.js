// teamView (src/game/visibility.js): the one place that decides what a team
// sees of the game. Until step 3c every team sees everything.
import { describe, it, expect } from 'vitest'
import { teamView } from '../src/game/visibility.js'
import { makeState } from './helpers.js'

describe('teamView', () => {
  it('currently shows every team the complete game state, unchanged', () => {
    const gs = makeState({ numTeams: 4 })
    const before = structuredClone(gs)
    for (let slot = 0; slot < 4; slot++) expect(teamView(gs, slot)).toEqual(before)
    expect(gs).toEqual(before) // must never modify the server state
  })
  it('requires the slot index of the viewing team', () => {
    const gs = makeState()
    expect(() => teamView(gs)).toThrow(TypeError)
    expect(() => teamView(gs, null)).toThrow(TypeError)
  })
})
