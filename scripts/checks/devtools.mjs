// Socket-level checks for the dev-fast-forward tool (step 3b-1).
// usage: node scripts/checks/devtools.mjs [repoDir]
import { startServer, wait, makeChecker, setupRoom, startGame } from './lib.mjs'

const { check, finish } = makeChecker()

// 1. DEV_TOOLS=1: the AI plays all remaining rounds for every team
{
  const srv = await startServer({ DEV_TOOLS: '1' })
  const { code, players } = await setupRoom(srv.url, { guests: 1, numTeams: 4, maxRounds: 10 })
  const gs = await startGame(code, players)
  check('1a gameState.devTools is set', gs.devTools === true)
  const errP = wait(players[1].sock, 'error', 800)
  players[1].sock.emit('dev-fast-forward', { roomCode: code })
  check('1b only the host may fast-forward', (await errP)?.code === 'NOT_HOST')
  const endP = wait(players[1].sock, 'game-ended', 5000)
  players[0].sock.emit('dev-fast-forward', { roomCode: code })
  const end = await endP
  check('1c game ends after all rounds', end?.gameState?.verlauf?.length === 10 && end.gameState.phase === 'ende', `rounds ${end?.gameState?.verlauf?.length}`)
  check('1d human teams stay human in the result', end?.gameState?.teams[0].istKI === false && end.gameState.teams[1].istKI === false)
  check('1e every team got a decision each round', end?.gameState?.verlauf.every(v => end.gameState.teams.every((_, i) => v[`rs_${i}`] ?? v[`${end.gameState.teams[i].name}_rs`])))
  players.forEach(p => p.sock.disconnect()); srv.proc.kill()
}

// 2. Without DEV_TOOLS, and with DEV_TOOLS=1 in production: inactive
for (const [label, env] of [['no DEV_TOOLS', {}], ['DEV_TOOLS=1 + NODE_ENV=production', { DEV_TOOLS: '1', NODE_ENV: 'production' }]]) {
  const srv = await startServer(env)
  const { code, players } = await setupRoom(srv.url, { guests: 0, numTeams: 2, maxRounds: 10 })
  const gs = await startGame(code, players)
  const endP = wait(players[0].sock, 'game-ended', 800)
  const rcP = wait(players[0].sock, 'round-complete', 800)
  players[0].sock.emit('dev-fast-forward', { roomCode: code })
  const [end, rc] = await Promise.all([endP, rcP])
  check(`2 ${label}: dev-fast-forward is ignored`, gs.devTools === undefined && end === null && rc === null)
  players[0].sock.disconnect(); srv.proc.kill()
}

process.exit(finish() ? 1 : 0)
