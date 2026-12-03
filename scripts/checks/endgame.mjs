// Socket-level checks for "Leave game" and the host's "End game" (early end).
// usage: node scripts/checks/endgame.mjs [repoDir]
import { startServer, connect, wait, sleep, record, makeChecker, setupRoom, startGame } from './lib.mjs'

const srv = await startServer()
const { check, finish } = makeChecker()
const dec = team => ({ harborShips: 0, coastalShips: 0, deepSeaShips: team.fleet, shipsToBuy: 0, shipsToSell: 0, newShipOrders: 0 })

// Every player submits for the current round; resolves with the host's round-complete state.
async function playRound(code, players, gs) {
  const rcP = wait(players[0].sock, 'round-complete')
  for (const p of players) p.sock.emit('submit-decision', { roomCode: code, runde: gs.runde, decision: dec(gs.teams[p.slotIndex]) })
  return (await rcP)?.gameState
}

// 1. A player leaves: the AI takes over the team for good, the game continues
{
  const { code, players: [h, g] } = await setupRoom(srv.url, { guests: 1 })
  const gs = await startGame(code, [h, g])
  const hostUpdates = record(h.sock, 'listings-updated')
  const status = wait(h.sock, 'decision-received')
  g.sock.emit('leave-room', { roomCode: code })
  const st = await status
  await sleep(200)
  check('1a others see the team as AI', hostUpdates.at(-1)?.teams?.[g.slotIndex]?.istKI === true)
  check('1b submitted counter counts only the remaining player', st?.total === 1, JSON.stringify(st))
  const rcP = wait(h.sock, 'round-complete')
  h.sock.emit('submit-decision', { roomCode: code, runde: gs.runde, decision: dec(gs.teams[0]) })
  const rc = await rcP
  check('1c game continues (round completes with the AI team)', rc?.gameState?.runde === gs.runde + 1)
  check('1d AI played the left team', rc?.gameState?.teams[g.slotIndex]?.roundSummary != null)
  const g2 = await connect(srv.url)
  g2.emit('rejoin-room', { sessions: [{ roomCode: code, token: g.token, takeover: true }] })
  check('1e no rejoin after leaving', !!(await wait(g2, 'rejoin-failed')))
  h.sock.disconnect(); g.sock.disconnect(); g2.disconnect()
}

// 2. The host leaves: the host role moves on, the new host can end the game
{
  const { code, players: [h, g] } = await setupRoom(srv.url, { guests: 1 })
  await startGame(code, [h, g])
  const hc = wait(g.sock, 'host-changed')
  h.sock.emit('leave-room', { roomCode: code })
  const changed = await hc
  check('2a remaining player is told they are host now', changed?.hostSlotIndex === g.slotIndex, JSON.stringify(changed))
  const endP = wait(g.sock, 'game-ended')
  g.sock.emit('end-game', { roomCode: code })
  const end = await endP
  check('2b new host can end the game', end?.gameState?.phase === 'ende')
  check('2c left host team is AI in the end state', end?.gameState?.teams[0]?.istKI === true)
  h.sock.disconnect(); g.sock.disconnect()
}

// 3. End game after a completed round: only the host, everyone gets the end
//    state, the round in progress is discarded
{
  const { code, players } = await setupRoom(srv.url, { guests: 2, numTeams: 3, maxRounds: 10 })
  const [h, g1, g2] = players
  const gs0 = await startGame(code, players)
  const after1 = await playRound(code, players, gs0)
  check('3a round 1 completed', after1?.runde === 2)
  await sleep(200)

  // Round 2 in progress: g1 lists 1 ship, host buys it (g2 passes → sold),
  // g1 lists another one that stays open, g2 submits a decision.
  const live = record(h.sock, 'listings-updated')
  const sold = wait(h.sock, 'listings-updated', 3000)
  g1.sock.emit('create-listing', { roomCode: code, ships: 1, askingPrice: 100 })
  const l1 = (await sold)?.listings?.[0]
  h.sock.emit('place-bid', { roomCode: code, listingId: l1?.id, amount: 200 })
  await sleep(200)
  g2.sock.emit('pass-listing', { roomCode: code, listingId: l1?.id })
  await sleep(300)
  g1.sock.emit('create-listing', { roomCode: code, ships: 1, askingPrice: 100 })
  await sleep(200)
  const mid = live.at(-1)
  check('3a2 mid-round: one lot sold, one open (setup for 3h/3i)',
    mid?.auctionHistory?.length === (after1.auctionHistory?.length ?? 0) + 1
      && mid?.listings?.filter(l => l.status === 'open').length === 1
      && mid?.teams?.[g1.slotIndex]?.fleet === after1.teams[g1.slotIndex].fleet - 2)
  g2.sock.emit('submit-decision', { roomCode: code, runde: after1.runde, decision: dec(after1.teams[g2.slotIndex]) })
  await sleep(200)

  // a non-host can't end the game
  const err = wait(g1.sock, 'error')
  const notEnded = wait(g1.sock, 'game-ended', 600)
  g1.sock.emit('end-game', { roomCode: code })
  check('3b non-host gets NOT_HOST', (await err)?.code === 'NOT_HOST')
  check('3c non-host request does not end the game', (await notEnded) === null)

  const ends = players.map(p => wait(p.sock, 'game-ended'))
  h.sock.emit('end-game', { roomCode: code })
  const got = await Promise.all(ends)
  check('3d every player gets game-ended', got.every(e => e?.gameState?.phase === 'ende'))
  const end = got[0]?.gameState
  check('3e endedEarly after round 1 of 10', end?.endedEarly?.completedRounds === 1 && end?.endedEarly?.maxRounds === 10, JSON.stringify(end?.endedEarly))
  check('3f only the completed round is in the history', end?.verlauf?.length === 1 && end?.runde === 1)
  check('3g no open listings left', Array.isArray(end?.auctionListings) && end.auctionListings.length === 0)
  const same = ['fleet', 'bankBalance', 'netWorth']
  const diffs = end?.teams?.flatMap((t, i) => same.filter(k => t[k] !== after1.teams[i][k]).map(k => `${i}.${k}: ${after1.teams[i][k]}→${t[k]}`)) ?? ['no teams']
  check('3h fleets/balances/net worth = state after round 1 (listing returned, sale undone)', diffs.length === 0, diffs.join(', '))
  check('3i auction history of round 2 discarded', (end?.auctionHistory?.length ?? -1) === (after1.auctionHistory?.length ?? 0))

  let rc = 0; h.sock.on('round-complete', () => rc++)
  for (const p of players) p.sock.emit('submit-decision', { roomCode: code, runde: after1.runde, decision: dec(after1.teams[p.slotIndex]) })
  h.sock.emit('end-game', { roomCode: code })
  await sleep(400)
  check('3j no further rounds after the end', rc === 0 && srv.alive())
  for (const p of players) p.sock.disconnect()
}

// 4. End game with 0 completed rounds
{
  const { code, players: [h, g] } = await setupRoom(srv.url, { guests: 1 })
  await startGame(code, [h, g])
  const ends = [wait(h.sock, 'game-ended'), wait(g.sock, 'game-ended')]
  h.sock.emit('end-game', { roomCode: code })
  const [eh, eg] = await Promise.all(ends)
  check('4a both players get game-ended', eh?.gameState?.phase === 'ende' && eg?.gameState?.phase === 'ende')
  check('4b 0 completed rounds, empty history', eh?.gameState?.endedEarly?.completedRounds === 0 && eh?.gameState?.verlauf?.length === 0)
  h.sock.disconnect(); g.sock.disconnect()
}

// 5. Malformed / foreign end-game requests are ignored without a crash
{
  const { code, players: [h] } = await setupRoom(srv.url, { guests: 0 })
  const stranger = await connect(srv.url)
  for (const bad of [null, 5, {}, { roomCode: 'ZZZZ' }, { roomCode: code }]) stranger.emit('end-game', bad)
  h.sock.emit('end-game', { roomCode: code }) // still in the lobby
  const ended = wait(h.sock, 'game-ended', 400)
  check('5a no end in the lobby / by a stranger', (await ended) === null && srv.alive())
  h.sock.disconnect(); stranger.disconnect()
}

// 6. Reload of the end screen: the same tab's token (takeover) gets the end
//    state again, also after every player has disconnected; another tab's
//    token (no takeover) does not; a voluntary leave ends the session
{
  const { code, players: [h, g] } = await setupRoom(srv.url, { guests: 1 })
  const gs = await startGame(code, [h, g])
  await playRound(code, [h, g], gs)
  const ends = [wait(h.sock, 'game-ended'), wait(g.sock, 'game-ended')]
  h.sock.emit('end-game', { roomCode: code })
  await Promise.all(ends)
  h.sock.disconnect(); g.sock.disconnect() // both "reload"
  await sleep(200)
  const h2 = await connect(srv.url)
  h2.emit('rejoin-room', { sessions: [{ roomCode: code, token: h.token, takeover: true }] })
  const rj = await wait(h2, 'rejoined')
  check('6a reload after the end: rejoined with the end state', rj?.ended === true && rj?.gameState?.phase === 'ende' && rj?.slotIndex === 0, JSON.stringify(rj && { ended: rj.ended, phase: rj.gameState?.phase }))
  check('6b end state is complete (history of the played round)', rj?.gameState?.verlauf?.length === 1)
  const other = await connect(srv.url)
  other.emit('rejoin-room', { sessions: [{ roomCode: code, token: g.token, takeover: false }] })
  check('6c new tab (no takeover) does not reopen the results', !!(await wait(other, 'rejoin-failed')))
  h2.disconnect()
  await sleep(100)
  const h3 = await connect(srv.url)
  h3.emit('rejoin-room', { sessions: [{ roomCode: code, token: h.token, takeover: true }] })
  check('6d second reload works too', (await wait(h3, 'rejoined'))?.ended === true)
  h3.emit('leave-room', { roomCode: code })
  await sleep(100)
  const h4 = await connect(srv.url)
  h4.emit('rejoin-room', { sessions: [{ roomCode: code, token: h.token, takeover: true }] })
  check('6e no results after a voluntary leave', !!(await wait(h4, 'rejoin-failed')))
  h3.disconnect(); h4.disconnect(); other.disconnect()
}

srv.proc.kill()
process.exit(finish() ? 1 : 0)
