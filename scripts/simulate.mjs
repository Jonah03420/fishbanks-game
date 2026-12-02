// Headless Fish Banks simulation against the REAL server.js (processRound etc.).
// Spawns `node server.js` on a free port and drives it with socket.io clients.
// AI teams are played by the server itself; scripted "human" clients either use
// the same AI functions from src/game/fishLogic.js or a fixed strategy.
//
// usage: node scripts/simulate.mjs <repoDir> [runsPerScenario] [all|default|hidden]
//   e.g. node scripts/simulate.mjs . 20
// The third argument picks the scenarios: 'default' = the full-information
// scenarios only (golden test), 'hidden' = the 'Original (hidden stock)'
// scenarios only (step 3c), 'all' (default) = both.
// Output: markdown tables (per-round sample runs, summary, invariant violations) on stdout.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import path from 'node:path'

const REPO = path.resolve(process.argv[2] || '.')
const RUNS = parseInt(process.argv[3] || '20')
const GROUP = process.argv[4] || 'all'
const require = createRequire(path.join(REPO, 'package.json'))
const { io } = require('socket.io-client')
const FL = await import(pathToFileURL(path.join(REPO, 'src/game/fishLogic.js')).href)
const { kiDecisionEasy, kiDecisionHard, berechneFischbestand, berechneFischbestandExakt } = FL
// Pure round rules (src/game/rules.js, since step 3b-1): the invariants below
// recompute the server's results with the same rule functions. Older code
// without rules.js: those checks are skipped.
const R = await import(pathToFileURL(path.join(REPO, 'src/game/rules.js')).href).catch(() => null)
// AI information (src/game/aiView.js, since step 3c): scripted easy/hard teams
// decide like the server AI, on their own view. Older code: the view as is.
const AV = await import(pathToFileURL(path.join(REPO, 'src/game/aiView.js')).href).catch(() => null)
const ownInfo = (gs, slot) => AV ? AV.withOwnEstimates(gs, slot) : gs
// ...and the probe ship after rounds without a signal (since step 3c-fix)
const probe = (dec, gs, slot) => AV?.withProbeShip ? AV.withProbeShip(dec, gs, slot) : dec
// Collapse = stock below this fraction of capacity (GAME_CONFIG.kollapsSchwelle, since step 3a-2b)
const KOLLAPS = FL.GAME_CONFIG.kollapsSchwelle ?? 0.01

const PORT = 39000 + Math.floor(Math.random() * 1000)
const URL = `http://localhost:${PORT}`

// ── server ────────────────────────────────────────────────────────────────────
const srv = spawn(process.execPath, ['server.js'], { cwd: REPO, env: { ...process.env, PORT: String(PORT), NODE_ENV: 'test' }, stdio: ['ignore', 'pipe', 'pipe'] })
let srvErr = ''
srv.stderr.on('data', d => { srvErr += d })
await new Promise((res, rej) => {
  srv.stdout.on('data', d => { if (String(d).includes('running on port')) res() })
  srv.on('exit', c => rej(new Error('server exited ' + c + srvErr)))
  setTimeout(() => rej(new Error('server start timeout')), 10000)
})

const wait = (sock, ev) => new Promise(r => sock.once(ev, r))
const connect = () => new Promise((res, rej) => {
  const s = io(URL, { transports: ['websocket'], forceNew: true, reconnection: false })
  s.once('connect', () => res(s)); s.once('connect_error', rej)
})

// ── strategies for scripted clients ───────────────────────────────────────────
// Mimic the server's view: AI decisions on the server run AFTER delivery.
const afterDelivery = t => ({ ...t, fleet: t.fleet + (t.shipsInDelivery || 0), shipsInDelivery: 0 })
// gs: the game state this team received (its own view); with hidden stock the
// AI strategies use the team's own estimate (ownInfo), as the server AI does.
const STRATS = {
  easy: (t, gs, slot) => probe(kiDecisionEasy(afterDelivery(t), ownInfo(gs, slot), gs.params), gs, slot),
  hard: (t, gs, slot) => probe(kiDecisionHard(afterDelivery(t), ownInfo(gs, slot), gs.params), gs, slot),
  greedy: t => ({ harborShips: 0, coastalShips: 0, deepSeaShips: t.fleet + (t.shipsInDelivery || 0), shipsToBuy: 0, shipsToSell: 0, newShipOrders: 0 }),
  // greedy + maximum expansion every round (overcapitalisation)
  greedyExpand: t => { const f = t.fleet + (t.shipsInDelivery || 0); return { harborShips: 0, coastalShips: 0, deepSeaShips: f, shipsToBuy: 0, shipsToSell: 0, newShipOrders: Math.ceil(f / 2) } },
  // manipulated client: claims 50 deep-sea ships regardless of fleet
  cheatPhantom: () => ({ harborShips: 0, coastalShips: 0, deepSeaShips: 50, shipsToBuy: 0, shipsToSell: 0, newShipOrders: 0 }),
  // manipulated client: allocates nothing (pays no operating costs at all)
  cheatIdle: () => ({ harborShips: 0, coastalShips: 0, deepSeaShips: 0, shipsToBuy: 0, shipsToSell: 0, newShipOrders: 0 }),
}

// ── one game ──────────────────────────────────────────────────────────────────
// humans: array of strategy names for scripted clients (slot 0 = host)
// infoMode: 'hidden' for the 'Original (hidden stock)' scenarios (else the default)
async function playGame({ humans, aiDifficulty, numTeams = 6, maxRounds = 20, infoMode }) {
  const socks = []
  const host = await connect(); socks.push(host)
  const settings = infoMode ? { numTeams, maxRounds, aiDifficulty, infoMode } : { numTeams, maxRounds, aiDifficulty }
  host.emit('create-room', { playerName: 'P0', settings })
  const { roomCode } = await wait(host, 'room-created')
  for (let i = 1; i < humans.length; i++) {
    const s = await connect(); socks.push(s)
    s.emit('join-room', { playerName: 'P' + i, roomCode }); await wait(s, 'room-joined')
  }
  const slotOf = new Map()
  const firstView = new Map() // hidden stock: every team decides on its own view
  const started = socks.map(s => wait(s, 'game-started').then(d => { slotOf.set(s, d.slotIndex); firstView.set(s, d.gameState) }))
  host.emit('start-game', { roomCode })
  const first = await wait(host, 'game-started'); await Promise.all(started)

  const rounds = []
  let ended = null
  const done = new Promise(res => host.once('game-ended', d => { ended = d.gameState; res() }))
  let roundErr = null
  host.on('round-error', e => { roundErr = e })

  const submitOne = (s, gs) => {
    const slot = slotOf.get(s); const strat = humans[slot]
    s.emit('submit-decision', { roomCode, decision: STRATS[strat](gs.teams[slot], gs, slot) })
  }
  // Full information: every view is the same, all decide on the host's copy
  // (unchanged since before step 3c). Hidden stock: each on its own view.
  const submitAll = gs => { for (const s of socks) submitOne(s, gs) }
  const snap = gs => {
    const v = gs.verlauf[gs.verlauf.length - 1]
    // fishExact: internal decimal stock (servers since step 3a-2; undefined before)
    return { runde: v.runde, fishBefore: v.fischbestand, catch: v.gesamtFang, fishAfter: gs.fischbestand, fishExact: gs.fischbestandExakt, price: v.marketShipPrice, weather: v.wetterfaktor,
      listingEvents: gs.letzteListingEvents || [],
      // ships in the AI listings created after the round (already taken out of the fleet)
      listedShips: gs.teams.map((_, i) => (gs.auctionListings || []).filter(l => l.sellerSlot === i).reduce((n, l) => n + l.ships, 0)),
      teams: gs.teams.map(t => ({ name: t.name, ai: t.istKI ? t.aiDifficulty : humans[gs.teams.indexOf(t)], fleet: t.fleet, del: t.shipsInDelivery, bank: t.bankBalance, nw: t.netWorth, rs: R ? v[R.rsKey(gs.teams.indexOf(t))] : v[`${t.name}_rs`], buys: t.instantBuyCount })),
      params: gs.params, maxRunden: gs.maxRunden }
  }
  if (infoMode === 'hidden') {
    host.on('round-complete', d => { rounds.push(snap(d.gameState)) })
    for (const s of socks) s.on('round-complete', d => submitOne(s, d.gameState))
    for (const s of socks) submitOne(s, firstView.get(s))
  } else {
    host.on('round-complete', d => { rounds.push(snap(d.gameState)); submitAll(d.gameState) })
    submitAll(first.gameState)
  }
  await Promise.race([done, new Promise((_, rej) => setTimeout(() => rej(new Error('game timeout ' + JSON.stringify(roundErr))), 30000))])
  rounds.push(snap(ended))
  if (infoMode === 'hidden') fillHidden(rounds, ended)
  socks.forEach(s => s.disconnect())
  return { rounds, final: ended, roundErr, initialPrice: first.gameState.marketShipPrice }
}

// Hidden-stock games: during the game the host only saw its own view (no
// stock, total catch, weather, other teams' money: null). The end state is
// complete (teamView reveals everything at the end), so the tables and
// checks take those values from its history. The decimal stock is not in the
// history: it is recomputed round by round from the start; the check then
// compares the last value with the server's final fischbestandExakt.
function fillHidden(rounds, ended) {
  const P = ended.params
  let exact = P.startingFishStock
  rounds.forEach((r, k) => {
    const v = ended.verlauf[r.runde - 1]
    const next = ended.verlauf[r.runde]
    const last = k === rounds.length - 1
    r.fishBefore = v.fischbestand
    r.catch = v.gesamtFang
    r.weather = v.wetterfaktor
    r.fishAfter = next ? next.fischbestand : ended.fischbestand
    exact = berechneFischbestandExakt(exact, r.catch, P)
    if (!last) r.fishExact = exact
    r.params = P
    r.teams.forEach((t, i) => {
      t.rs = v[R.rsKey(i)]
      if (t.bank == null) t.bank = t.rs.finalBalance
      // net worth in the history is before the AI listings took ships out
      if (t.nw == null) t.nw = v[R.nwKey(i)] - (r.listedShips[i] || 0) * r.price
    })
  })
}

// ── invariant checks ──────────────────────────────────────────────────────────
function check(rounds, violations, initialPrice) {
  const v = (k, msg) => { violations[k] = violations[k] || { n: 0, ex: msg }; violations[k].n++ }
  rounds.forEach((r, k) => {
    const P = r.params; const max = P.maxFishPopulation
    if (!Number.isFinite(r.fishAfter) || r.fishAfter < 0 || r.fishAfter > max) v('fish out of range', `R${r.runde} fish=${r.fishAfter}`)
    // With a decimal stock, compare against the exact pre-round value (previous round's exact result)
    const exact = r.fishExact !== undefined && berechneFischbestandExakt
    const stockBefore = exact ? (k === 0 ? r.fishBefore : rounds[k - 1].fishExact) : r.fishBefore
    if (r.catch > stockBefore + 1e-9) v('catch > available stock', `R${r.runde} catch=${r.catch} stock=${stockBefore}`)
    if (exact) {
      const expExact = berechneFischbestandExakt(stockBefore, r.catch, P)
      if (Math.abs(expExact - r.fishExact) > 1e-6 || Math.round(r.fishExact) !== r.fishAfter) v('fish update ≠ berechneFischbestandExakt', `R${r.runde} ${expExact} vs ${r.fishExact}`)
    } else {
      const exp = berechneFischbestand(r.fishBefore, r.catch, P)
      if (exp !== r.fishAfter) v('fish update ≠ berechneFischbestand', `R${r.runde} ${exp} vs ${r.fishAfter}`)
    }
    if (r.price < 150 || r.price > 1500 || !Number.isFinite(r.price)) v('market price out of [150,1500]', `R${r.runde} ${r.price}`)
    r.teams.forEach(t => {
      for (const k of ['fleet', 'bank', 'nw', 'del']) if (!Number.isFinite(t[k])) v(`NaN/∞ in team.${k}`, `R${r.runde} ${t.name} ${k}=${t[k]}`)
      if (t.fleet < 0 || !Number.isInteger(t.fleet)) v('fleet negative/non-integer', `R${r.runde} ${t.name} ${t.fleet}`)
      if (Math.abs(t.nw - (t.bank + t.fleet * r.price)) > 0.5) v('netWorth ≠ bank + fleet·price', `R${r.runde} ${t.name}`)
      const rs = t.rs; if (!rs) { v('missing roundSummary', `R${r.runde} ${t.name}`); return }
      for (const [k, val] of Object.entries(rs)) if (typeof val === 'number' && !Number.isFinite(val)) v(`NaN in roundSummary.${k}`, `R${r.runde} ${t.name}`)
      const alloc = rs.harborShips + rs.coastalShips + rs.deepSeaShips
      if (alloc > rs.deployedShips) v('allocated ships > fleet (phantom ships)', `R${r.runde} ${t.name} alloc=${alloc} fleet=${rs.deployedShips}`)
      if (alloc < rs.deployedShips) v('allocated ships < fleet (ships without op. cost)', `R${r.runde} ${t.name} alloc=${alloc} fleet=${rs.deployedShips}`)
      const expOp = rs.harborShips * P.harborCost + rs.coastalShips * P.coastalCost + rs.deepSeaShips * P.deepSeaCost
      if (expOp !== rs.opCosts) v('op costs ≠ 50/150/250 per ship', `R${r.runde} ${t.name}`)
      const expZins = R ? R.interestOnMinBalance(rs.minBalance, P.interestRate) : Math.round(rs.minBalance * (rs.minBalance >= 0 ? P.interestRate : 0.05))
      if (rs.zinsen !== expZins) v('interest ≠ minBalance·(2%|5%)', `R${r.runde} ${t.name}`)
      if (rs.coastalShips && rs.coastalFang / rs.coastalShips > 15 * 1.1 + 0.5) v('coastal catch/ship > 15·1.1', `R${r.runde} ${t.name}`)
      if (rs.deepSeaShips && rs.deepSeaFang / rs.deepSeaShips > 25 * 1.1 + 0.5) v('deep catch/ship > 25·1.1', `R${r.runde} ${t.name}`)
      if (rs.fishRevenue !== Math.round(rs.fang * P.fishPrice)) v('revenue ≠ catch·20', `R${r.runde} ${t.name}`)
      const maxOrd = R ? R.maxNewOrders(rs.deployedShips, r.runde, r.maxRunden) : Math.ceil(rs.deployedShips / 2)
      if (rs.actualOrder > maxOrd) v('orders > ceil(fleet/2)', `R${r.runde} ${t.name}`)
      if (r.runde >= r.maxRunden && rs.actualOrder > 0) v('order in last round', `R${r.runde} ${t.name}`)
      if (rs.orderCost !== rs.actualOrder * P.newShipPrice) v('order cost ≠ n·300', `R${r.runde} ${t.name}`)
      // The round summary lines must add up to the final balance (since step 3b-1)
      if (R?.rsKey) {
        const sum = rs.startBalance + rs.auctionSaleIncome - rs.auctionBuyCost + rs.quickSellIncome - rs.quickBuyCost - rs.opCosts + rs.fishRevenue + rs.zinsen - rs.orderCost
        if (sum !== rs.finalBalance) v('round summary lines ≠ final balance', `R${r.runde} ${t.name} ${sum} vs ${rs.finalBalance}`)
      }
      if (rs.quickBuyCost > 2 * Math.round(1500 * 1.5)) v('emergency buys > 2', `R${r.runde} ${t.name}`)
      if (R && rs.quickBuyCost % R.emergencyPrices(k === 0 ? initialPrice : rounds[k - 1].price).buy !== 0) v('emergency buy price ≠ rules.emergencyPrices', `R${r.runde} ${t.name}`)
      if (t.bank < 0) v('negative bank balance (info)', `R${r.runde} ${t.name} ${t.bank}`)
    })
    // Market price: recompute with the rules (fleets before this round's deliveries)
    if (R) {
      const prevPrice = k === 0 ? initialPrice : rounds[k - 1].price
      const fleets = r.teams.map((t, i) => ({ fleet: t.fleet - (t.rs?.deliveredShips || 0) + (r.listedShips[i] || 0) }))
      const exp = R.nextMarketPrice(prevPrice, r.listingEvents, fleets)
      if (exp !== r.price) v('market price ≠ rules.nextMarketPrice', `R${r.runde} ${exp} vs ${r.price}`)
    }
  })
}

// ── output ────────────────────────────────────────────────────────────────────
const fmt = n => (Math.round(n)).toLocaleString('en-US')
function printGame(title, rounds) {
  console.log(`\n### ${title}\n`)
  const names = rounds[0].teams.map((t, i) => `T${i}(${t.ai})`)
  console.log('| R | fish before | catch | fish after | weather | ship price | ' + names.map(n => `${n} money / NW / fleet`).join(' | ') + ' |')
  console.log('|' + '---|'.repeat(6 + names.length))
  for (const r of rounds) {
    console.log(`| ${r.runde} | ${fmt(r.fishBefore)} | ${fmt(r.catch)} | ${fmt(r.fishAfter)} | ${r.weather.toFixed(3)} | ${r.price} | ` + r.teams.map(t => `${fmt(t.bank)} / ${fmt(t.nw)} / ${t.fleet}${t.del ? '+' + t.del : ''}`).join(' | ') + ' |')
  }
}

const SCENARIOS = [
  { key: 'all-easy', desc: 'all easy AI (5 server AI + 1 scripted easy)', humans: ['easy'], aiDifficulty: 'easy' },
  { key: 'all-hard', desc: 'all hard AI (5 server AI + 1 scripted hard)', humans: ['hard'], aiDifficulty: 'hard' },
  { key: 'mixed', desc: 'mixed: 3 server easy AI + 3 scripted hard AI', humans: ['hard', 'hard', 'hard'], aiDifficulty: 'easy' },
  { key: 'greedy', desc: 'greedy: 6 scripted teams, all ships deep sea, no trading/orders', humans: Array(6).fill('greedy'), aiDifficulty: 'easy' },
  { key: 'greedy-expand', desc: 'greedy + max new orders every round (overcapitalisation)', humans: Array(6).fill('greedyExpand'), aiDifficulty: 'easy' },
  { key: 'cheat-phantom', desc: 'manipulated client: slot 0 sends deepSeaShips=50 (fleet 3), 5 easy AI', humans: ['cheatPhantom'], aiDifficulty: 'easy' },
  { key: 'cheat-idle', desc: 'manipulated client: slot 0 allocates 0 ships, 5 easy AI', humans: ['cheatIdle'], aiDifficulty: 'easy' },
  // 'Original (hidden stock)' information mode (step 3c): teams and AI only know their own catch per ship
  { key: 'all-hard-hidden', desc: 'hidden stock: all hard AI (5 server AI + 1 scripted hard), deciding on their own catch per ship', humans: ['hard'], aiDifficulty: 'hard', infoMode: 'hidden' },
  { key: 'mixed-hidden', desc: 'hidden stock: 3 server easy AI + 3 scripted hard AI, deciding on their own catch per ship', humans: ['hard', 'hard', 'hard'], aiDifficulty: 'easy', infoMode: 'hidden' },
].filter(sc => GROUP === 'all' || (GROUP === 'hidden') === (sc.infoMode === 'hidden'))

const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN
const summary = []
try {
  for (const sc of SCENARIOS) {
    const violations = {}
    const stats = { collapseRound: [], endCollapsed: 0, finalFish: [], minFish: [], winnerNW: [], lastNW: [], meanNW: [], rounds: [], negBankTeams: 0 }
    let firstRounds = null
    for (let run = 0; run < RUNS; run++) {
      const { rounds, initialPrice } = await playGame(sc)
      if (!firstRounds) firstRounds = rounds
      check(rounds, violations, initialPrice)
      const last = rounds[rounds.length - 1]
      stats.rounds.push(last.runde)
      stats.finalFish.push(last.fishAfter)
      stats.minFish.push(Math.min(...rounds.map(r => r.fishAfter)))
      const collapsed = r => r.fishAfter < KOLLAPS * r.params.maxFishPopulation
      const c = rounds.find(collapsed); stats.collapseRound.push(c ? c.runde : null)
      if (collapsed(last)) stats.endCollapsed++
      stats.meanNW.push(avg(last.teams.map(t => t.nw)))
      const nws = last.teams.map(t => t.nw).sort((a, b) => b - a)
      stats.winnerNW.push(nws[0]); stats.lastNW.push(nws[nws.length - 1])
      stats.negBankTeams += last.teams.filter(t => t.bank < 0).length
    }
    printGame(`${sc.key} — ${sc.desc} (sample run 1 of ${RUNS})`, firstRounds)
    summary.push({ sc, stats, violations })
  }
} finally {
  srv.kill()
}

console.log(`\n### Summary over ${RUNS} runs per scenario\n`)
console.log(`Collapse = stock below ${KOLLAPS * 100} % of capacity after a round.\n`)
console.log('| scenario | rounds played (avg) | collapsed runs | avg collapse round | runs ending collapsed | final fish avg (min–max) | min fish avg | winner NW avg | last-place NW avg | mean NW (all teams) | teams ending with negative bank |')
console.log('|---|---|---|---|---|---|---|---|---|---|---|')
for (const { sc, stats } of summary) {
  const col = stats.collapseRound.filter(x => x != null)
  console.log(`| ${sc.key} | ${avg(stats.rounds).toFixed(1)} | ${col.length}/${RUNS} | ${col.length ? avg(col).toFixed(1) : '–'} | ${stats.endCollapsed}/${RUNS} | ${fmt(avg(stats.finalFish))} (${fmt(Math.min(...stats.finalFish))}–${fmt(Math.max(...stats.finalFish))}) | ${fmt(avg(stats.minFish))} | ${fmt(avg(stats.winnerNW))} | ${fmt(avg(stats.lastNW))} | ${fmt(avg(stats.meanNW))} | ${stats.negBankTeams} |`)
}
console.log('\n### Invariant violations\n')
for (const { sc, violations } of summary) {
  const ks = Object.keys(violations)
  console.log(`- **${sc.key}**: ` + (ks.length ? ks.map(k => `${k} ×${violations[k].n} (e.g. ${violations[k].ex})`).join('; ') : 'none'))
}
if (srvErr.trim()) console.log('\nserver stderr:\n' + srvErr)
process.exit(0)
