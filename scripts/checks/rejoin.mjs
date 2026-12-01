// Socket-level checks for rejoin (step 3a-2b, item 12).
// usage: node scripts/checks/rejoin.mjs [repoDir]
import { startServer, connect, wait, sleep, record, makeChecker, setupRoom, startGame } from './lib.mjs'

const srv = await startServer()
const { check, finish } = makeChecker()
const dec = team => ({ harborShips: 0, coastalShips: 0, deepSeaShips: team.fleet, shipsToBuy: 0, shipsToSell: 0, newShipOrders: 0 })

// 1. Disconnect → AI takes over → rejoin gives the team back with the current state
{
  const { code, players: [h, g] } = await setupRoom(srv.url, { guests: 1 })
  const gs = await startGame(code, [h, g])
  const hostUpdates = record(h.sock, 'listings-updated')
  g.sock.disconnect()
  await sleep(300)
  const lastTeams = hostUpdates.at(-1)?.teams
  check('1a others see the dropped team as AI', lastTeams?.[g.slotIndex]?.istKI === true)

  const g2 = await connect(srv.url)
  g2.emit('rejoin-room', { sessions: [{ roomCode: code, token: g.token, takeover: false }] })
  const r = await wait(g2, 'rejoined')
  check('1b rejoin succeeds with same slot', r?.slotIndex === g.slotIndex, JSON.stringify({ slot: r?.slotIndex }))
  check('1c rejoin sends the current game state', r?.gameState?.runde === gs.runde && Array.isArray(r?.gameState?.teams))
  check('1d team is human again', r?.gameState?.teams[g.slotIndex].istKI === false)
  check('1e nothing submitted yet → alreadySubmitted=false', r?.alreadySubmitted === false)
  await sleep(200)
  check('1f others see the team as human again', hostUpdates.at(-1)?.teams?.[g.slotIndex]?.istKI === false)

  // the round now waits for the rejoined player and completes once both submit
  let rc = 0; h.sock.on('round-complete', () => rc++)
  h.sock.emit('submit-decision', { roomCode: code, runde: gs.runde, decision: dec(gs.teams[0]) })
  await sleep(300)
  check('1g round waits for the rejoined player', rc === 0)
  g2.emit('submit-decision', { roomCode: code, runde: gs.runde, decision: dec(gs.teams[g.slotIndex]) })
  await sleep(400)
  check('1h rejoined player can submit, round completes', rc === 1)
  h.sock.disconnect(); g2.disconnect()
}

// 2. Decision submitted before the drop is kept
{
  const { code, players: [h, g] } = await setupRoom(srv.url, { guests: 1 })
  const gs = await startGame(code, [h, g])
  g.sock.emit('submit-decision', { roomCode: code, runde: gs.runde, decision: dec(gs.teams[g.slotIndex]) })
  await sleep(200)
  g.sock.disconnect()
  await sleep(200)
  const g2 = await connect(srv.url)
  g2.emit('rejoin-room', { sessions: [{ roomCode: code, token: g.token }] })
  const r = await wait(g2, 'rejoined')
  check('2a decision kept → alreadySubmitted=true', r?.alreadySubmitted === true)
  await sleep(300) // let the rejoin's own decision-received broadcast pass
  g2.emit('submit-decision', { roomCode: code, runde: gs.runde, decision: dec(gs.teams[g.slotIndex]) })
  const dup = await wait(h.sock, 'decision-received', 300)
  check('2b second submit for the same round is ignored', dup === null)
  const rcP = wait(g2, 'round-complete')
  h.sock.emit('submit-decision', { roomCode: code, runde: gs.runde, decision: dec(gs.teams[0]) })
  const rc = await rcP
  const rs = rc?.gameState?.teams[g.slotIndex]?.roundSummary
  check('2c round uses the kept human decision', rs && rs.deepSeaShips === gs.teams[g.slotIndex].fleet && rs.harborShips === 0)
  h.sock.disconnect(); g2.disconnect()
}

// 3. Round continues while away; rejoin lands in the next round
{
  const { code, players: [h, g] } = await setupRoom(srv.url, { guests: 1 })
  const gs = await startGame(code, [h, g])
  g.sock.disconnect()
  await sleep(200)
  const rcP = wait(h.sock, 'round-complete')
  h.sock.emit('submit-decision', { roomCode: code, runde: gs.runde, decision: dec(gs.teams[0]) })
  check('3a round completes without the dropped player (AI plays)', !!(await rcP))
  const g2 = await connect(srv.url)
  g2.emit('rejoin-room', { sessions: [{ roomCode: code, token: g.token }] })
  const r = await wait(g2, 'rejoined')
  check('3b rejoin gets the next round', r?.gameState?.runde === gs.runde + 1, `runde ${r?.gameState?.runde}`)
  h.sock.disconnect(); g2.disconnect()
}

// 4. A connected team can only be taken over by the same tab (takeover=true)
{
  const { code, players: [h, g] } = await setupRoom(srv.url, { guests: 1 })
  await startGame(code, [h, g])
  const other = await connect(srv.url)
  other.emit('rejoin-room', { sessions: [{ roomCode: code, token: g.token, takeover: false }] })
  check('4a other tab cannot take a connected team', !!(await wait(other, 'rejoin-failed')))
  const kickedP = wait(g.sock, 'kicked')
  const same = await connect(srv.url)
  same.emit('rejoin-room', { sessions: [{ roomCode: code, token: g.token, takeover: true }] })
  check('4b same tab (takeover) replaces its stale connection', (await wait(same, 'rejoined'))?.slotIndex === g.slotIndex)
  check('4c old connection is told it was replaced', !!(await kickedP))
  h.sock.disconnect(); same.disconnect(); other.disconnect(); g.sock.disconnect()
}

// 5. Last human drops → room is paused, not deleted; rejoin makes them host again
{
  const { code, players: [h] } = await setupRoom(srv.url, { guests: 0 })
  const gs = await startGame(code, [h])
  h.sock.disconnect()
  await sleep(300)
  const h2 = await connect(srv.url)
  h2.emit('rejoin-room', { sessions: [{ roomCode: code, token: h.token }] })
  const r = await wait(h2, 'rejoined')
  check('5a solo player can rejoin (room was kept)', r?.gameState?.runde === gs.runde)
  const rcP = wait(h2, 'round-complete')
  h2.emit('submit-decision', { roomCode: code, runde: gs.runde, decision: dec(gs.teams[0]) })
  check('5b game continues after rejoin', !!(await rcP))
  h2.disconnect()
}

// 6. Tokens that must not work
{
  const { code, players: [h, g] } = await setupRoom(srv.url, { guests: 1 })
  await startGame(code, [h, g])
  g.sock.emit('leave-room', { roomCode: code })
  await sleep(200)
  const g2 = await connect(srv.url)
  g2.emit('rejoin-room', { sessions: [{ roomCode: code, token: g.token }] })
  check('6a voluntary leave ends the session', !!(await wait(g2, 'rejoin-failed')))

  const lobby = await setupRoom(srv.url, { guests: 1 })
  lobby.players[1].sock.disconnect()
  await sleep(200)
  const l2 = await connect(srv.url)
  l2.emit('rejoin-room', { sessions: [{ roomCode: lobby.code, token: lobby.players[1].token }] })
  check('6b no rejoin into a lobby (slot was freed)', !!(await wait(l2, 'rejoin-failed')))

  for (const bad of [null, 5, { sessions: 'x' }, { sessions: [null, { token: 5 }, { roomCode: code, token: 'short' }] }]) g2.emit('rejoin-room', bad)
  await sleep(300)
  check('6c malformed rejoin payloads are rejected without crash', srv.alive())
  const tokenLeak = JSON.stringify((await (async () => { h.sock.emit('update-settings', { roomCode: code, settings: {} }); return wait(h.sock, 'error') })()))
  check('6d (sanity) no session token in error payloads', !tokenLeak.includes(h.token))
  h.sock.disconnect(); g2.disconnect(); l2.disconnect(); lobby.players[0].sock.disconnect()
}

// 7. Tokens never appear in broadcast room data
{
  const h = await connect(srv.url)
  h.emit('create-room', { playerName: 'Host', settings: { numTeams: 3 } })
  const c = await wait(h, 'room-created')
  const g = await connect(srv.url)
  const upd = wait(h, 'room-updated')
  g.emit('join-room', { playerName: 'Guest', roomCode: c.roomCode })
  const j = await wait(g, 'room-joined')
  const room = JSON.stringify((await upd).room)
  check('7 session tokens are not broadcast in room data', !room.includes(c.sessionToken) && !room.includes(j.sessionToken))
  h.disconnect(); g.disconnect()
}

srv.proc.kill()
process.exit(finish() ? 1 : 0)
