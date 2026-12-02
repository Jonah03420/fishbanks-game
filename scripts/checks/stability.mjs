// Socket-level stability checks (step 3a-1): malformed payloads, double submit,
// double join, host handover, unique team names.
// usage: node scripts/checks/stability.mjs [repoDir]
import { startServer, connect, wait, sleep, makeChecker } from './lib.mjs'

const srv = await startServer()
const { check, finish } = makeChecker()

async function room(numTeams = 3, maxRounds = 10, playerName = 'Host') {
  const h = await connect(srv.url)
  h.emit('create-room', { playerName, settings: { numTeams, maxRounds } })
  const d = await wait(h, 'room-created')
  return { h, code: d.roomCode, room: d.room }
}
const allDeep = team => ({ harborShips: 0, coastalShips: 0, deepSeaShips: team.fleet, shipsToBuy: 0, shipsToSell: 0, newShipOrders: 0 })

// 1. Malformed payloads never crash the server
{
  const s = await connect(srv.url)
  const events = ['create-room', 'join-room', 'leave-room', 'update-settings', 'start-game', 'submit-decision', 'create-listing', 'place-bid', 'cancel-listing', 'pass-listing', 'rejoin-room']
  const bad = [null, 42, 'x', [], true, { roomCode: 5, playerName: {}, settings: null, decision: null }]
  for (const ev of events) for (const p of bad) s.emit(ev, p)
  s.emit('join-room')
  await sleep(500)
  check('1 malformed payloads do not crash the server', srv.alive())
  s.disconnect()
}

// 2. Double submit processes one round; stale rounds are ignored
{
  const { h, code } = await room()
  h.emit('start-game', { roomCode: code })
  const gs = (await wait(h, 'game-started')).gameState
  let rc = 0; h.on('round-complete', () => rc++)
  h.emit('submit-decision', { roomCode: code, runde: gs.runde, decision: allDeep(gs.teams[0]) })
  h.emit('submit-decision', { roomCode: code, runde: gs.runde, decision: allDeep(gs.teams[0]) })
  await sleep(600)
  check('2a double submit processes one round', rc === 1, `round-complete ×${rc}`)
  h.emit('submit-decision', { roomCode: code, runde: gs.runde, decision: allDeep(gs.teams[0]) })
  check('2b submit for an old round is ignored', (await wait(h, 'decision-received', 400)) === null)
  h.disconnect()
}

// 3. One socket holds at most one slot
{
  const { h, code } = await room(4)
  const g = await connect(srv.url)
  g.emit('join-room', { playerName: 'Guest', roomCode: code })
  g.emit('join-room', { playerName: 'Guest', roomCode: code })
  await sleep(400)
  const updP = wait(h, 'room-updated')
  h.emit('update-settings', { roomCode: code, settings: {} })
  const humans = (await updP).room.slots.filter(s => !s.isAI).length
  check('3a double join takes only one slot', humans === 2, `humans=${humans}`)
  h.emit('join-room', { playerName: 'Host2', roomCode: code })
  check('3b host joining its own room is rejected', (await wait(h, 'error', 400))?.code === 'ALREADY_IN_ROOM')
  const other = await room(3)
  const updH = wait(h, 'room-updated'), joined = wait(g, 'room-joined')
  g.emit('join-room', { playerName: 'Guest', roomCode: other.code })
  const j = await joined, upd = await updH
  check('3c joining a second room frees the first slot', !!j && upd?.room.slots.filter(s => !s.isAI).length === 1)
  h.disconnect(); g.disconnect(); other.h.disconnect()
}

// 4. Host handover: the new host is visible and can start
{
  const { h, code } = await room(3)
  const g = await connect(srv.url)
  g.emit('join-room', { playerName: 'Guest', roomCode: code })
  const j = await wait(g, 'room-joined')
  await sleep(200)
  let last = null; g.on('room-updated', d => { last = d.room })
  h.emit('leave-room', { roomCode: code })
  await sleep(300)
  check('4a room exposes hostSlotIndex of the new host, no socket id', last?.hostSlotIndex === j.slotIndex && last?.host === undefined)
  const st = wait(g, 'game-started')
  g.emit('start-game', { roomCode: code })
  check('4b new host can start the game', !!(await st))
  g.disconnect(); h.disconnect()
}

// 5. Team names are unique
{
  const { h, code } = await room(5, 10, 'Player')
  const names = []
  for (const n of ['Player', 'player', 'Sea Bot', 'fischbestand']) {
    const s = await connect(srv.url)
    s.emit('join-room', { playerName: n, roomCode: code })
    const d = await wait(s, 'room-joined')
    names.push(d.room.slots[d.slotIndex].name)
  }
  const all = ['Player', ...names]
  check('5 team names are unique', new Set(all.map(n => n.toLowerCase())).size === all.length, all.join(' | '))
  h.disconnect()
}

await sleep(200)
check('server alive at the end', srv.alive())
srv.proc.kill()
process.exit(finish() ? 1 : 0)
