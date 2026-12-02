// Runs every socket-level check script in scripts/checks/ (except helpers)
// one after another; exits with 1 if any of them fails.
// usage: node scripts/checks/run-all.mjs
import { readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(dir, '..', '..')
const skip = new Set(['lib.mjs', 'run-all.mjs'])
const scripts = readdirSync(dir).filter(f => f.endsWith('.mjs') && !skip.has(f)).sort()

let failed = 0
for (const file of scripts) {
  console.log(`\n── ${file} ──`)
  const res = spawnSync(process.execPath, [path.join(dir, file), repo], { stdio: 'inherit' })
  if (res.status !== 0) failed++
}
console.log(`\n${scripts.length - failed}/${scripts.length} check scripts passed`)
process.exit(failed ? 1 : 0)
