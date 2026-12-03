// Shared helpers for socket-level checks against the real server.js.
// Each check script spawns its own server on a random port.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'

export const REPO = path.resolve(process.argv[2] || '.')
const require = createRequire(path.join(REPO, 'package.json'))
const { io } = require('socket.io-client')

// Server start: cold starts (first run after a fresh `npm ci`, cold module
// cache) can take much longer than a warm one, and a random port can be
// taken. startServer() therefore waits until the server has logged that it
// listens AND its /health answers (so a foreign process on the same port
// can't pass for it), up to START_TIMEOUT_MS, and retries on another random
// port if the start fails (exit, e.g. EADDRINUSE, or timeout).
const START_TIMEOUT_MS = 30000
const START_ATTEMPTS = 3

async function healthy(url) {
  try {
    const res = await fetch(`${url}/health`, { signal: AbortSignal.timeout(2000) })
    return res.ok && (await res.json()).status === 'ok'
  } catch {
    return false
  }
}

async function startOnce(port, extraEnv) {
  const url = `http://localhost:${port}`
  const env = { ...process.env, PORT: String(port), NODE_ENV: 'test', DEV_TOOLS: '', ...extraEnv }
  const proc = spawn(process.execPath, ['server.js'], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] })
  let log = ''
  let exitCode = null
  proc.stdout.on('data', d => { log += d }); proc.stderr.on('data', d => { log += d })
  proc.on('exit', c => { exitCode = c ?? 'signal' })
  const deadline = Date.now() + START_TIMEOUT_MS
  while (Date.now() < deadline) {
    if (exitCode !== null) throw new Error(`server exited ${exitCode}: ${log.trim()}`)
    if (log.includes('running on port') && await healthy(url)) {
      return { url, proc, log: () => log, alive: () => proc.exitCode === null && proc.signalCode === null }
    }
    await new Promise(r => setTimeout(r, 100))
  }
  proc.kill()
  throw new Error(`server start timeout after ${START_TIMEOUT_MS / 1000} s (no /health): ${log.trim()}`)
}

export async function startServer(extraEnv = {}) {
  let lastError
  for (let attempt = 1; attempt <= START_ATTEMPTS; attempt++) {
    const port = 43000 + Math.floor(Math.random() * 1000)
    try {
      return await startOnce(port, extraEnv)
    } catch (err) {
      lastError = err
      console.error(`server start on port ${port} failed (attempt ${attempt}/${START_ATTEMPTS}): ${err.message.split('\n')[0]}`)
    }
  }
  throw lastError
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

