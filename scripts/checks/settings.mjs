// Socket-level checks for the Instructor Settings (step 3c item 3): the host's
// settings reach the game, every value is validated by the server.
// usage: node scripts/checks/settings.mjs [repoDir]
import { startServer, connect, wait, makeChecker, startGame } from './lib.mjs'

const { check, finish } = makeChecker()
const srv = await startServer()

async function createRoom(settings) {
  const host = await connect(srv.url)
  host.emit('create-room', { playerName: 'Host', settings })
  const created = await wait(host, 'room-created')
  return { host, code: created.roomCode, room: created.room }
}

// 1. Valid Instructor Settings are used for room and game
{
  const custom = {
    numTeams: 3, maxRounds: 15, aiDifficulty: 'hard', infoMode: 'full', startingFleet: 5,
    startingBalance: 8000, fishPrice: 25, newShipPrice: 400, interestRate: 0.03,
    maxFishPopulation: 8000, startingFish: 5000, reproductionRate: 0.08,
    operatingCosts: { harbor: 40, coastal: 140, deepSea: 240 },
  }
  const { host, code, room } = await createRoom(custom)
  const s = room.settings
  check('1a room settings = Instructor Settings', Object.entries(custom).every(([k, v]) => JSON.stringify(s[k]) === JSON.stringify(v)), JSON.stringify(s))
  check('1b slots follow numTeams', room.slots.length === 3)
  const gs = await startGame(code, [{ sock: host }])
  const p = gs.params
  check('1c game parameters from the settings',
    p.fishPrice === 25 && p.newShipPrice === 400 && p.interestRate === 0.03 && p.harborCost === 40 && p.coastalCost === 140 &&
    p.deepSeaCost === 240 && p.maxFishPopulation === 8000 && p.startingFishStock === 5000 && p.fishReproductionRate === 0.08,
    JSON.stringify(p))
  check('1d game state from the settings',
    gs.maxRunden === 15 && gs.fischbestand === 5000 && gs.teams.every(t => t.fleet === 5 && t.bankBalance === 8000) &&
    gs.teams.filter(t => t.istKI).every(t => t.aiDifficulty === 'hard'))
  host.disconnect()
}

// 2. Invalid values are dropped: the defaults stay
{
  const { host, room } = await createRoom({
    numTeams: 9, maxRounds: 13, aiDifficulty: 'x', infoMode: 'partial', startingFleet: 0.5, startingBalance: -100,
    fishPrice: 'free', newShipPrice: 1e9, interestRate: 3, maxFishPopulation: 0, startingFish: -1, reproductionRate: 50,
    operatingCosts: { harbor: -1, coastal: 'x', deepSea: 1e7 },
  })
  const { room: defaults, host: h2 } = await createRoom({})
  check('2 invalid settings → defaults', JSON.stringify(room.settings) === JSON.stringify(defaults.settings), JSON.stringify(room.settings))
  check('2b defaults: full information', defaults.settings.infoMode === 'full')
  host.disconnect(); h2.disconnect()
}

// 3. update-settings (lobby / Instructor Settings saved in the waiting room)
{
  const { host, code } = await createRoom({})
  const guest = await connect(srv.url)
  const joinedUpdate = wait(host, 'room-updated') // the host hears about the join first
  guest.emit('join-room', { playerName: 'Guest', roomCode: code }); await wait(guest, 'room-joined')
  await joinedUpdate

  let upd = wait(host, 'room-updated')
  host.emit('update-settings', { roomCode: code, settings: { fishPrice: 30, infoMode: 'hidden', maxFishPopulation: 3000, operatingCosts: { coastal: 120 } } })
  let s = (await upd)?.room?.settings
  check('3a valid update applied', s?.fishPrice === 30 && s.infoMode === 'hidden' && s.maxFishPopulation === 3000 && s.operatingCosts.coastal === 120 && s.operatingCosts.deepSea === 250)
  check('3b starting stock capped to the capacity, and not sent in hidden mode', s?.startingFish === null)

  upd = wait(host, 'room-updated')
  host.emit('update-settings', { roomCode: code, settings: { fishPrice: -5, interestRate: 2, infoMode: 'x', startingFleet: 50 } })
  s = (await upd)?.room?.settings
  check('3c invalid update ignored', s?.fishPrice === 30 && s.interestRate === 0.02 && s.infoMode === 'hidden' && s.startingFleet === 3)

  const err = wait(guest, 'error')
  guest.emit('update-settings', { roomCode: code, settings: { fishPrice: 99 } })
  check('3d only the host may change settings', (await err)?.code === 'NOT_HOST')

  const gs = await startGame(code, [{ sock: host }, { sock: guest }])
  check('3e game uses the updated settings', gs.params.fishPrice === 30 && gs.params.coastalCost === 120 && gs.params.maxFishPopulation === 3000 && gs.params.infoMode === 'hidden')
  host.disconnect(); guest.disconnect()
}

check('server still running', srv.alive())
srv.proc.kill()
process.exit(finish() ? 1 : 0)
