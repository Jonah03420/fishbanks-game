// Socket-level checks for the non-binding fishing agreement
// (src/game/agreement.js, server/handlers/agreement.js): propose, accept,
// decline, withdraw, validation, compliance per round, what each team gets
// ('Original (hidden stock)': kept / broken only, no numbers) and leaving.
// usage: node scripts/checks/agreement.mjs [repoDir]
import { startServer, connect, wait, sleep, makeChecker, setupRoom, startGame } from './lib.mjs'

const { check, finish } = makeChecker()
const srv = await startServer()

const dec = (harbor, coastal, deep) => ({ harborShips: harbor, coastalShips: coastal, deepSeaShips: deep, shipsToBuy: 0, shipsToSell: 0, newShipOrders: 0 })
// The next agreement-updated of every player
const updates = players => Promise.all(players.map(p => wait(p.sock, 'agreement-updated')))
// Plays one round with the given decisions; resolves with every player's round-complete
async function round(code, players, runde, decisions) {
  const done = players.map(p => wait(p.sock, 'round-complete', 5000))
  players.forEach((p, i) => p.sock.emit('submit-decision', { roomCode: code, runde, decision: decisions[i] }))
  return Promise.all(done)
}

// 1. Three human teams (+ AI): the whole life of an agreement
{
  const { code, players } = await setupRoom(srv.url, { guests: 2, numTeams: 4, maxRounds: 10 })
  await startGame(code, players)
  const [host, g1, g2] = players.map(p => p.sock)
  const err = async (sock, ev, payload) => { sock.emit(ev, { roomCode: code, ...payload }); return (await wait(sock, 'agreement-error'))?.code }

  // validation of the proposal
  check('1a limit out of range / not a whole number refused', await err(host, 'propose-agreement', { limit: 11 }) === 'LIMIT_RANGE'
    && await err(host, 'propose-agreement', { limit: -1 }) === 'LIMIT_RANGE' && await err(host, 'propose-agreement', { limit: '2' }) === 'LIMIT_RANGE'
    && await err(host, 'propose-agreement', { limit: 1.5 }) === 'LIMIT_RANGE')
  let got = updates(players)
  host.emit('propose-agreement', { roomCode: code, limit: 2 })
  got = await got
  const a1 = got[0]?.agreements?.[0]
  check('1b proposal reaches every human team', got.every(u => u?.agreements?.length === 1 && u.agreements[0].status === 'proposed')
    && a1?.limit === 2 && a1.proposerSlot === 0, JSON.stringify(a1))
  check('1c only one open agreement per room', await err(g1, 'propose-agreement', { limit: 3 }) === 'ALREADY_OPEN')

  // an outsider (not in the room) and a malformed payload change nothing
  const outsider = await connect(srv.url)
  const silent = wait(host, 'agreement-updated', 400)
  outsider.emit('propose-agreement', { roomCode: code, limit: 1 })
  outsider.emit('respond-agreement', { roomCode: code, agreementId: 'a1', accept: true })
  outsider.emit('withdraw-agreement', { roomCode: code, agreementId: 'a1' })
  g1.emit('respond-agreement', null)
  g1.emit('respond-agreement', 'junk')
  check('1d outsiders and junk payloads are ignored', await silent === null)
  outsider.disconnect()
  check('1e bad answer payload / unknown agreement refused', await err(g1, 'respond-agreement', { agreementId: 'a1', accept: 'yes' }) === 'BAD_REQUEST'
    && await err(g1, 'respond-agreement', { agreementId: 'a9', accept: true }) === 'NO_AGREEMENT')
  check('1f the proposer cannot accept twice', await err(host, 'respond-agreement', { agreementId: 'a1', accept: true }) === 'ALREADY_RESPONDED')

  // accept → active from round 2; no double accept; decline
  got = updates(players)
  g1.emit('respond-agreement', { roomCode: code, agreementId: 'a1', accept: true })
  got = await got
  check('1g second acceptance: active from the next round', got.every(u => u.agreements[0].status === 'active' && u.agreements[0].activeFrom === 2))
  check('1h no double accept', await err(g1, 'respond-agreement', { agreementId: 'a1', accept: true }) === 'ALREADY_RESPONDED')
  got = updates(players)
  g2.emit('respond-agreement', { roomCode: code, agreementId: 'a1', accept: false })
  got = await got
  check('1i decline is recorded', got[0].agreements[0].responses[2]?.answer === 'declined')
  check('1j declined team cannot accept or withdraw', await err(g2, 'respond-agreement', { agreementId: 'a1', accept: true }) === 'ALREADY_RESPONDED'
    && await err(g2, 'withdraw-agreement', { agreementId: 'a1' }) === 'NOT_A_PARTY')

  // compliance: round 1 not active yet; round 2 host 3 deep (broken), g1 2 deep (kept)
  const decisions = [dec(0, 0, 3), dec(1, 0, 2), dec(0, 0, 3)]
  let rc = await round(code, players, 1, decisions)
  check('2a round 1: nothing recorded before the agreement applies', rc[0].gameState.agreements[0].rounds.length === 0)
  rc = await round(code, players, 2, decisions)
  const rec = rc[2].gameState.agreements[0].rounds
  check('2b round 2: kept / broken per party with the deep-sea ships', rec.length === 1 && rec[0].runde === 2
    && JSON.stringify(rec[0].parties) === JSON.stringify([{ slot: 0, deepSea: 3, kept: false, byAI: false }, { slot: 1, deepSea: 2, kept: true, byAI: false }]),
    JSON.stringify(rec))
  check('2c the AI team and the declining team are no parties', rec[0].parties.every(p => p.slot === 0 || p.slot === 1))
  // the allocation itself is untouched (nothing enforced): the host fished with 3 in the deep sea
  check('2d nothing enforced: the breaking allocation was played as submitted', rc[0].gameState.teams[0].deepSeaShips === 3)

  // withdraw → ended; everybody sees who and when; a new proposal is possible
  got = updates(players)
  g1.emit('withdraw-agreement', { roomCode: code, agreementId: 'a1' })
  got = await got
  const ended = got[2].agreements[0]
  check('3a withdrawal ends it below two parties, visible to all', ended.status === 'ended' && ended.endedRound === 3
    && JSON.stringify(ended.withdrawals) === JSON.stringify([{ slot: 1, runde: 3, reason: 'withdrew' }]))
  check('3b no second withdrawal', await err(g1, 'withdraw-agreement', { agreementId: 'a1' }) === 'NO_AGREEMENT')
  got = updates(players)
  g2.emit('propose-agreement', { roomCode: code, limit: 1 })
  got = await got
  check('3c new proposal once none is open', got[0].agreements.length === 2 && got[0].agreements[1].status === 'proposed')

  // leaving for good withdraws; the proposal then has failed (no second party left to wait for)
  got = updates([players[0], players[2]])
  g1.emit('respond-agreement', { roomCode: code, agreementId: 'a2', accept: true })
  await got
  got = updates([players[0], players[2]])
  g1.emit('leave-room', { roomCode: code })
  got = await got
  const a2 = got[0].agreements[1]
  check('3d a party leaving the game withdraws ("left")', a2.withdrawals.some(w => w.slot === 1 && w.reason === 'left') && a2.status === 'ended', JSON.stringify(a2))
  players.forEach(p => p.sock.disconnect())
}

// 4. Original (hidden stock): no numbers during the game, revealed at the end
//    (the host ends the game early after round 2)
{
  const host = await connect(srv.url)
  host.emit('create-room', { playerName: 'Host', settings: { numTeams: 3, maxRounds: 10, infoMode: 'hidden' } })
  const { roomCode: code } = await wait(host, 'room-created')
  const guest = await connect(srv.url)
  guest.emit('join-room', { playerName: 'Guest', roomCode: code })
  await wait(guest, 'room-joined')
  const players = [{ sock: host }, { sock: guest }]
  await startGame(code, players)
  let got = updates(players)
  host.emit('propose-agreement', { roomCode: code, limit: 1 })
  await got
  got = updates(players)
  guest.emit('respond-agreement', { roomCode: code, agreementId: 'a1', accept: true })
  await got
  await round(code, players, 1, [dec(0, 0, 3), dec(2, 0, 1)])
  const rc = await round(code, players, 2, [dec(0, 0, 3), dec(2, 0, 1)])
  const parties = rc.flatMap(r => r.gameState.agreements[0].rounds.flatMap(x => x.parties))
  check('4a hidden: kept / broken per party, no deep-sea numbers', parties.length === 4
    && parties.every(p => p.deepSea === null && typeof p.kept === 'boolean')
    && parties.filter(p => p.slot === 0).every(p => !p.kept) && parties.filter(p => p.slot === 1).every(p => p.kept), JSON.stringify(parties))
  got = updates(players)
  guest.emit('withdraw-agreement', { roomCode: code, agreementId: 'a1' })
  got = await got
  check('4b hidden: agreement-updated carries no numbers either', got.every(u => u.agreements[0].rounds.every(r => r.parties.every(p => p.deepSea === null))))
  // the host ends the game (after round 2): the end state shows everything
  const end = wait(host, 'game-ended', 5000)
  host.emit('end-game', { roomCode: code })
  const endGs = (await end)?.gameState
  check('4c game end reveals the numbers', endGs?.agreements?.[0]?.rounds?.[0]?.parties?.[0]?.deepSea === 3)
  check('4d no agreement events after the end', await (async () => {
    host.emit('propose-agreement', { roomCode: code, limit: 2 })
    return (await wait(host, 'agreement-updated', 300)) === null && (await wait(host, 'agreement-error', 100)) === null
  })())
  host.disconnect(); guest.disconnect()
}

// 5. A single human team cannot make an agreement (AI teams are no parties)
{
  const { code, players } = await setupRoom(srv.url, { guests: 0, numTeams: 3 })
  await startGame(code, players)
  players[0].sock.emit('propose-agreement', { roomCode: code, limit: 2 })
  check('5 one human team: NEED_TWO_HUMANS', (await wait(players[0].sock, 'agreement-error'))?.code === 'NEED_TWO_HUMANS')
  players[0].sock.disconnect()
}

await sleep(100)
check('server still running', srv.alive())
srv.proc.kill()
process.exit(finish() ? 1 : 0)
