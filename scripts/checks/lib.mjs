// Shared helpers for socket-level checks against the real server.js.
// Each check script spawns its own server on a random port.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'

export const REPO = path.resolve(process.argv[2] || '.')
const require = createRequire(path.join(REPO, 'package.json'))
const { io } = require('socket.io-client')

export async function startServer(extraEnv = {}) {
  const port = 43000 + Math.floor(Math.random() * 1000)
  const env = { ...process.env, PORT: String(port), NODE_ENV: 'test', DEV_TOOLS: '', ...extraEnv }
  const proc = spawn(process.execPath, ['server.js'], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] })
  let log = ''
  proc.stdout.on('data', d => { log += d }); proc.stderr.on('data', d => { log += d })
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('server start timeout')), 8000)
    proc.stdout.on('data', d => { if (String(d).includes('running on port')) { clearTimeout(t); res() } })
    proc.on('exit', c => rej(new Error('server exited ' + c + log)))
  })
  return { url: `http://localhost:${port}`, proc, log: () => log, alive: () => proc.exitCode === null }
}

export const sleep = ms => new Promise(r => setTimeout(r, ms))

// Resolves with the event payload, or null after `ms`.
export const wait = (sock, ev, ms = 2000) => new Promise(r => {
  const t = setTimeout(() => { sock.off(ev, h); r(null) }, ms)
  const h = d => { clearTimeout(t); r(d ?? {}) }
  sock.once(ev, h)
})

export const connect = url => new Promise((res, rej) => {
  const s = io(url, { transports: ['websocket'], forceNew: true, reconnection: false })
  s.once('connect', () => res(s)); s.once('connect_error', rej)
})

// Collects every payload of an event (latest at the end).
export function record(sock, ev) {
  const list = []
  sock.on(ev, d => list.push(d))
  return list
}

export function makeChecker() {
  const results = []
  const check = (name, ok, info = '') => {
    results.push({ name, ok })
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`)
  }
  const finish = () => {
    const failed = results.filter(r => !r.ok).length
    console.log(`\n${results.length - failed}/${results.length} passed`)
    return failed
  }
  return { check, finish }
}

// Host creates a room (numTeams, maxRounds), guests join; returns sockets + tokens.
export async function setupRoom(url, { guests = 0, numTeams = 3, maxRounds = 10 } = {}) {
  const host = await connect(url)
  host.emit('create-room', { playerName: 'Host', settings: { numTeams, maxRounds } })
  const created = await wait(host, 'room-created')
  const players = [{ sock: host, slotIndex: 0, token: created.sessionToken }]
  for (let i = 0; i < guests; i++) {
    const g = await connect(url)
    g.emit('join-room', { playerName: `Guest${i + 1}`, roomCode: created.roomCode })
    const j = await wait(g, 'room-joined')
    players.push({ sock: g, slotIndex: j.slotIndex, token: j.sessionToken })
  }
  return { code: created.roomCode, players }
}

export async function startGame(code, players) {
  const started = players.map(p => wait(p.sock, 'game-started'))
  players[0].sock.emit('start-game', { roomCode: code })
  const res = await Promise.all(started)
  return res[0].gameState
}

export const allIn = gs => team => ({ harborShips: 0, coastalShips: 0, deepSeaShips: team.fleet, shipsToBuy: 0, shipsToSell: 0, newShipOrders: 0 })
