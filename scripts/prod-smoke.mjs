// Production smoke test in a real browser (headless Chromium via Playwright).
// Catches what the dev server (and so test:layout) can't: bundling problems of
// the production build, e.g. circular imports between chunks.
//
//   1. npm run build
//   2. static check of dist/assets: no circular imports between JS chunks
//   3. NODE_ENV=production node server.js on a free port (serves dist/)
//   4. per information mode (Full, then "Original (hidden stock)"): create a
//      room with 10 rounds, start the game, play every round (Confirm Round /
//      Continue), open Reports, Market and Dashboard once, reach "Play Again"
// Fails on any uncaught page error or console error.
//
// usage:  node scripts/prod-smoke.mjs [--skip-build]   (npm run test:prod)
// needs:  npm i --no-save playwright && npx playwright install chromium
import path from 'node:path'
import net from 'node:net'
import { readdirSync, readFileSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ROUNDS = 10
const failures = []
const fail = msg => { failures.push(msg); console.log(`  FAIL ${msg}`) }

let chromium
try {
  ({ chromium } = await import('playwright'))
} catch {
  console.error('Playwright is not installed: npm i --no-save playwright && npx playwright install chromium')
  process.exit(2)
}

// 1. production build
if (!process.argv.includes('--skip-build')) {
  console.log('building…')
  const b = spawnSync('npm', ['run', 'build'], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' })
  if (b.status !== 0) {
    console.error(b.stdout, b.stderr)
    process.exit(1)
  }
}

// 2. chunk import graph (static imports only; import() runs later and can't
// create an initialisation cycle). A cycle means one chunk can run before the
// chunk it uses is initialised ("TypeError: x is not a function").
function chunkGraph() {
  const dir = path.join(REPO, 'dist', 'assets')
  const graph = new Map()
  for (const f of readdirSync(dir).filter(f => f.endsWith('.js'))) {
    const src = readFileSync(path.join(dir, f), 'utf8')
    const deps = new Set()
    for (const m of src.matchAll(/(?:\bfrom|\bimport)\s*["']\.\/([^"']+\.js)["']/g)) deps.add(m[1])
    graph.set(f, [...deps])
  }
  return graph
}
function findCycles(graph) {
  const cycles = [], state = new Map(), stack = []
  const visit = n => {
    state.set(n, 1); stack.push(n)
    for (const d of graph.get(n) || []) {
      if (state.get(d) === 1) cycles.push([...stack.slice(stack.indexOf(d)), d].join(' → '))
      else if (!state.has(d)) visit(d)
    }
    stack.pop(); state.set(n, 2)
  }
  for (const n of graph.keys()) if (!state.has(n)) visit(n)
  return cycles
}
const cycles = findCycles(chunkGraph())
if (cycles.length) for (const c of cycles) fail(`circular chunk import: ${c}`)
else console.log('chunk graph: no circular imports')

// 3. production server on a free port
const freePort = () => new Promise((res, rej) => {
  const s = net.createServer().listen(0, () => { const { port } = s.address(); s.close(() => res(port)) })
  s.on('error', rej)
})
const port = await freePort()
const server = spawn(process.execPath, ['server.js'], {
  cwd: REPO, env: { ...process.env, PORT: String(port), NODE_ENV: 'production', DEV_TOOLS: '' }, stdio: ['ignore', 'pipe', 'pipe'],
})
await new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('server start timeout')), 20000)
  server.stdout.on('data', d => { if (String(d).includes('running on port')) { clearTimeout(t); res() } })
  server.on('exit', c => rej(new Error(`server exited ${c}`)))
})
const url = `http://localhost:${port}`
console.log(`production server on ${url}`)

// 4. play through, once per information mode
async function playGame(browser, mode) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } })
  const page = await ctx.newPage()
  page.on('pageerror', e => fail(`[${mode}] page error: ${e.message}`))
  page.on('console', m => { if (m.type() === 'error') fail(`[${mode}] console error: ${m.text()}`) })
  const step = async (name, fn) => {
    try { await fn() } catch (e) { fail(`[${mode}] ${name}: ${e.message.split('\n')[0]}`); throw e }
  }
  try {
    await step('start page', async () => {
      await page.goto(url)
      await page.getByText('Server online').waitFor()
    })
    await step('create room', async () => {
      await page.getByRole('button', { name: 'Create Game' }).first().click()
      await page.getByRole('button', { name: 'Create Room' }).click()
      await page.getByText('Game Settings').first().waitFor()
      if (mode === 'hidden') await page.getByRole('radio', { name: 'Original (hidden stock)' }).click()
      await page.getByRole('radio', { name: String(ROUNDS), exact: true }).click()
      await page.waitForTimeout(200)
      await page.getByRole('button', { name: 'Start Game' }).click()
    })
    await step('how to play dialog', async () => {
      // opens by itself at the first game start of a browser; Escape closes it
      const howTo = page.getByRole('dialog', { name: 'How to play' })
      await howTo.waitFor()
      await page.keyboard.press('Escape')
      await howTo.waitFor({ state: 'hidden' })
    })
    const decide = () => page.getByRole('button', { name: /^Allocate all|^Confirm Round/ })
    for (let r = 1; r <= ROUNDS; r++) {
      await step(`round ${r}`, async () => {
        await decide().waitFor()
        const plus = page.getByRole('button', { name: 'More ships to Coastal' })
        while (await plus.isEnabled()) await plus.click()
        await page.getByRole('button', { name: new RegExp(`^Confirm Round ${r}$`) }).click()
        if (r < ROUNDS) {
          await page.getByRole('button', { name: new RegExp(`Continue to Round ${r + 1}`) }).click()
        } else {
          // last round: the end state (game-ended) may open the end screen
          // directly, otherwise the summary offers "View Final Results"
          const final = page.getByRole('button', { name: /View Final Results/ })
          const again = page.getByRole('button', { name: 'Play Again' })
          await final.or(again).first().waitFor({ timeout: 20000 })
          if (await final.isVisible()) await final.click()
        }
      })
      if (r === 2) {
        // every tab once, with data in the tables and charts
        await step('tabs', async () => {
          await decide().waitFor()
          await page.getByRole('tab', { name: 'Reports', exact: true }).click()
          await page.getByText('Fishery Data').waitFor()
          await page.getByRole('tab', { name: 'Market', exact: true }).click()
          await page.getByText('Fleet Overview').waitFor()
          await page.getByRole('tab', { name: 'Dashboard', exact: true }).click()
          await page.waitForTimeout(500)
        })
      }
    }
    await step('end screen', async () => {
      await page.getByRole('button', { name: 'Play Again' }).waitFor({ timeout: 20000 })
      await page.waitForTimeout(1000) // charts render, confetti may load
    })
    console.log(`  ${mode}: ${ROUNDS} rounds played, end screen reached`)
  } catch {
    // already recorded by step()
  } finally {
    await ctx.close()
  }
}

let browser
try {
  browser = await chromium.launch()
  for (const mode of ['full', 'hidden']) {
    console.log(`mode ${mode === 'full' ? 'Full information' : 'Original (hidden stock)'}`)
    await playGame(browser, mode)
  }
} finally {
  await browser?.close()
  server.kill()
}

if (failures.length) {
  console.log(`\n${failures.length} problem(s):\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
console.log('\nproduction build OK: no circular chunk imports, both modes played through without errors')
