// Golden snapshot of the seeded simulation (protects refactorings: the game
// must behave byte-identically). Used by tests/golden.test.js.
//
//   node scripts/golden.mjs            print the current seeded output
//   node scripts/golden.mjs --update   rewrite the stored snapshots
//
// Two snapshots: the default (full-information) scenarios, unchanged since
// before step 3c, and the 'Original (hidden stock)' scenarios (step 3c).
// Only update a snapshot on purpose, i.e. after an approved rule change.
import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const GOLDEN_RUNS = 2
export const GOLDEN_FILE = path.join(repo, 'tests', 'golden', `sim-seeded-${GOLDEN_RUNS}runs.md`)
export const GOLDEN_HIDDEN_FILE = path.join(repo, 'tests', 'golden', `sim-seeded-${GOLDEN_RUNS}runs-hidden.md`)

// group: 'default' (full information) or 'hidden' (scripts/simulate.mjs)
export function runSeededSimulation(runs = GOLDEN_RUNS, group = 'default') {
  const seed = pathToFileURL(path.join(repo, 'scripts', 'seed-random.mjs')).href
  const res = spawnSync(process.execPath, [path.join(repo, 'scripts', 'simulate.mjs'), repo, String(runs), group], {
    cwd: repo,
    env: { ...process.env, NODE_OPTIONS: `--import=${seed}`, DEV_TOOLS: '' },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
  if (res.status !== 0) throw new Error(`simulation failed (${res.status}): ${res.stderr}`)
  return res.stdout
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const [group, file] of [['default', GOLDEN_FILE], ['hidden', GOLDEN_HIDDEN_FILE]]) {
    const out = runSeededSimulation(GOLDEN_RUNS, group)
    if (process.argv.includes('--update')) {
      writeFileSync(file, out)
      console.log(`written: ${path.relative(repo, file)} (${out.length} bytes)`)
    } else {
      process.stdout.write(out)
    }
  }
}
