// Golden test: the seeded simulation (real server.js via sockets) must produce
// exactly the stored output. Protects refactorings like step 3b-2.
// Update ONLY after an approved rule change: node scripts/golden.mjs --update
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { runSeededSimulation, GOLDEN_FILE, GOLDEN_HIDDEN_FILE, GOLDEN_RUNS } from '../scripts/golden.mjs'

describe('golden seeded simulation', () => {
  it('matches the stored snapshot byte for byte (default settings)', () => {
    const expected = readFileSync(GOLDEN_FILE, 'utf8')
    const actual = runSeededSimulation(GOLDEN_RUNS, 'default')
    expect(actual).toBe(expected)
  }, 120000)
  it("matches the stored snapshot byte for byte ('Original (hidden stock)' scenarios, step 3c)", () => {
    const expected = readFileSync(GOLDEN_HIDDEN_FILE, 'utf8')
    const actual = runSeededSimulation(GOLDEN_RUNS, 'hidden')
    expect(actual).toBe(expected)
  }, 120000)
})
