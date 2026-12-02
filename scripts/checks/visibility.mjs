// Socket-level checks for the information modes (step 3c): what really goes
// over the wire to each client. 'Original (hidden stock)': no stock value and
// no other team's money in ANY event during the game (game-started,
// round-complete, listings-updated, room-updated, rejoined); everything at
// the end (game-ended). 'Full information': everything, as before.
// usage: node scripts/checks/visibility.mjs [repoDir]
import { startServer, connect, wait, sleep, makeChecker, record } from './lib.mjs'

const { check, finish } = makeChecker()
const srv = await startServer()

// Keys that carry the stock — must be null wherever they appear
const STOCK_KEYS = new Set([
  'fischbestand', 'fischbestandExakt', 'gesamtFang', 'wetterfaktor', 'wachstum',
  'letzterGesamtFang', 'letzterWetterfaktor', 'catchFactor', 'startingFishStock', 'startingFish',
])
function stockLeaks(value, path = '') {
  if (value == null || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([k, v]) => {
    const p = `${path}.${k}`
    if (STOCK_KEYS.has(k) && v != null) return [`${p}=${JSON.stringify(v)}`]
    return stockLeaks(v, p)
  })
}
// Money / catch of a team other than `me` that is not null
function otherTeamLeaks(teams, me) {
  return (teams || []).flatMap((t, i) => i === me ? [] :
    ['bankBalance', 'netWorth', 'letzterFang', 'letzteZinsen', 'roundSummary'].filter(k => t[k] != null).map(k => `teams[${i}].${k}`))
}
function historyLeaks(verlauf, me, n) {
  return (verlauf || []).flatMap(v => Array.from({ length: n }, (_, i) => i).filter(i => i !== me)
    .flatMap(i => [`nw_${i}`, `rs_${i}`].filter(k => v[k] != null).map(k => `verlauf[${v.runde}].${k}`)))
}
const decision = fleet => ({ harborShips: 0, coastalShips: 1, deepSeaShips: Math.max(0, fleet - 1), shipsToBuy: 0, shipsToSell: 0, newShipOrders: 0 })

async function playGame(infoMode, rounds = 10) {
  const host = await connect(srv.url)
  host.emit('create-room', { playerName: 'Host', settings: { numTeams: 3, maxRounds: rounds, infoMode } })
  const created = await wait(host, 'room-created')
  const code = created.roomCode
  const guest = await connect(srv.url)
  const joinedUpdate = wait(host, 'room-updated')
  guest.emit('join-room', { playerName: 'Guest', roomCode: code })
  const joined = await wait(guest, 'room-joined')
  await joinedUpdate
  // every event the guest (slot 1) receives
  const events = ['game-started', 'round-complete', 'listings-updated', 'room-updated', 'rejoined', 'game-ended']
  const got = Object.fromEntries(events.map(e => [e, record(guest, e)]))
  const hostEnd = wait(host, 'game-ended', 20000)
  const guestEnd = wait(guest, 'game-ended', 20000)
  const startedH = wait(host, 'game-started'), startedG = wait(guest, 'game-started')
  host.emit('start-game', { roomCode: code })
  let [gsH, gsG] = (await Promise.all([startedH, startedG])).map(d => d.gameState)
  for (let r = 1; r <= rounds; r++) {
    // the host lists a ship in round 2 → listings-updated to the guest
    if (r === 2) { host.emit('create-listing', { roomCode: code, ships: 1, askingPrice: 600 }); await sleep(100) }
    const nextH = r < rounds ? wait(host, 'round-complete', 5000) : null
    const nextG = r < rounds ? wait(guest, 'round-complete', 5000) : null
    host.emit('submit-decision', { roomCode: code, runde: gsH.runde, decision: decision(gsH.teams[0].fleet) })
    guest.emit('submit-decision', { roomCode: code, runde: gsG.runde, decision: decision(gsG.teams[1].fleet) })
    if (nextH) { gsH = (await nextH).gameState; gsG = (await nextG).gameState }
  }
  const [endH, endG] = await Promise.all([hostEnd, guestEnd])
  host.disconnect(); guest.disconnect()
  return { got, joined, endH: endH?.gameState, endG: endG?.gameState, me: joined.slotIndex }
}

// 1. Original (hidden stock)
{
  const { got, endG, me } = await playGame('hidden')
  const during = [
    ...got['game-started'].map(d => ['game-started', d.gameState]),
    ...got['round-complete'].map(d => ['round-complete', d.gameState]),
    ...got['room-updated'].filter(d => d.room?.gameState).map(d => ['room-updated', d.room.gameState]),
  ]
  check('1a events received during the game', got['game-started'].length === 1 && got['round-complete'].length === 9 && got['listings-updated'].length > 0,
    `round-complete ${got['round-complete'].length}, listings-updated ${got['listings-updated'].length}`)
  const stock = during.flatMap(([e, gs]) => stockLeaks(gs).map(l => `${e}${l}`))
  check('1b no stock value in game-started / round-complete / room-updated', stock.length === 0, stock.slice(0, 3).join(', '))
  const money = during.flatMap(([e, gs]) => [...otherTeamLeaks(gs.teams, me), ...historyLeaks(gs.verlauf, me, 3)].map(l => `${e}.${l}`))
  check("1c no other team's catch / balance / net worth (now and in the history)", money.length === 0, money.slice(0, 3).join(', '))
  const listingLeaks = got['listings-updated'].flatMap(d => [...stockLeaks(d), ...otherTeamLeaks(d.teams, me)])
  check('1d listings-updated: no stock, no other teams\' money', listingLeaks.length === 0, listingLeaks.slice(0, 3).join(', '))
  const roomLeaks = got['room-updated'].flatMap(d => stockLeaks(d.room?.settings))
  check('1e room settings: no starting stock', roomLeaks.length === 0, roomLeaks.join(', '))
  const last = got['round-complete'].at(-1).gameState
  check('1f own data and own catch are there', last.teams[me].bankBalance != null && last.verlauf.every(v => v[`rs_${me}`]?.fang != null))
  check('1g other fleets are visible', last.teams.every(t => Number.isInteger(t.fleet)))
  check('1h game-ended reveals everything',
    endG?.phase === 'ende' && endG.fischbestand != null && endG.verlauf.every(v => v.fischbestand != null && v.rs_0 && v.rs_2 && v.wetterfaktor != null) &&
    endG.teams.every(t => t.bankBalance != null))
}

// 2. Full information (default): everything visible, as before step 3c
{
  const { got, endG, me } = await playGame(undefined)
  const last = got['round-complete'].at(-1).gameState
  check('2a stock and history visible', last.fischbestand != null && last.verlauf.every(v => v.fischbestand != null && v.gesamtFang != null))
  check("2b other teams' money and round summaries visible", otherTeamLeaks(last.teams, me).length === 2 * 5 && historyLeaks(last.verlauf, me, 3).length === 2 * 2 * last.verlauf.length)
  check('2c params.infoMode = full', last.params.infoMode === 'full' && endG?.phase === 'ende')
}

// 3. Rejoin during a hidden game: the rejoined state is the team's view too
{
  const host = await connect(srv.url)
  host.emit('create-room', { playerName: 'Host', settings: { numTeams: 3, maxRounds: 10, infoMode: 'hidden' } })
  const { roomCode: code } = await wait(host, 'room-created')
  const guest = await connect(srv.url)
  guest.emit('join-room', { playerName: 'Guest', roomCode: code })
  const { sessionToken, slotIndex } = await wait(guest, 'room-joined')
  const sg = wait(guest, 'game-started')
  host.emit('start-game', { roomCode: code }); await sg
  guest.disconnect(); await sleep(150)
  const g2 = await connect(srv.url)
  g2.emit('rejoin-room', { sessions: [{ roomCode: code, token: sessionToken, takeover: false }] })
  const r = await wait(g2, 'rejoined')
  const leaks = r ? [...stockLeaks(r.gameState), ...otherTeamLeaks(r.gameState.teams, slotIndex)] : ['no rejoined event']
  check('3 rejoined: team view, nothing hidden leaks', leaks.length === 0, leaks.slice(0, 3).join(', '))
  host.disconnect(); g2.disconnect()
}

check('server still running', srv.alive())
srv.proc.kill()
process.exit(finish() ? 1 : 0)
