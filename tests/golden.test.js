// Golden test: the seeded simulation (real server.js via sockets) must produce
// exactly the stored output. Protects refactorings like step 3b-2.
// Update ONLY after an approved rule change: node scripts/golden.mjs --update
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { runSeededSimulation, GOLDEN_FILE } from '../scripts/golden.mjs'

describe('golden seeded simulation', () => {
  it('matches the stored snapshot byte for byte', () => {
    const expected = readFileSync(GOLDEN_FILE, 'utf8')
    const actual = runSeededSimulation()
    expect(actual).toBe(expected)
  }, 120000)
})
