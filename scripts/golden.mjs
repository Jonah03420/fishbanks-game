// Golden snapshot of the seeded simulation (protects refactorings: the game
// must behave byte-identically). Used by tests/golden.test.js.
//
//   node scripts/golden.mjs            print the current seeded output
//   node scripts/golden.mjs --update   rewrite the stored snapshot
//
// Only update the snapshot on purpose, i.e. after an approved rule change.
import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const GOLDEN_RUNS = 2
export const GOLDEN_FILE = path.join(repo, 'tests', 'golden', `sim-seeded-${GOLDEN_RUNS}runs.md`)

export function runSeededSimulation(runs = GOLDEN_RUNS) {
  const seed = pathToFileURL(path.join(repo, 'scripts', 'seed-random.mjs')).href
  const res = spawnSync(process.execPath, [path.join(repo, 'scripts', 'simulate.mjs'), repo, String(runs)], {
    cwd: repo,
    env: { ...process.env, NODE_OPTIONS: `--import=${seed}`, DEV_TOOLS: '' },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
  if (res.status !== 0) throw new Error(`simulation failed (${res.status}): ${res.stderr}`)
  return res.stdout
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = runSeededSimulation()
  if (process.argv.includes('--update')) {
    writeFileSync(GOLDEN_FILE, out)
    console.log(`written: ${path.relative(repo, GOLDEN_FILE)} (${out.length} bytes)`)
  } else {
    process.stdout.write(out)
  }
}
