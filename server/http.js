// Express app: CORS, health/status endpoints and (in production) the built frontend.
import express from 'express'
import cors from 'cors'
import path from 'node:path'
import process from 'node:process'
import { CORS_ORIGIN, IS_PRODUCTION, ROOT_DIR } from './config.js'
import { rooms } from './rooms.js'

export function createApp() {
  const app = express()
  app.use(cors({ origin: CORS_ORIGIN }))
  app.use(express.json())

  app.get('/health', (_req, res) => {
    let connections = 0
    rooms.forEach(room => {
      room.slots.forEach(s => { if (!s.isAI && s.isConnected) connections++ })
    })
    res.json({
      status: 'ok',
      rooms: rooms.size,
      connections,
      uptime: Math.floor(process.uptime())
    })
  })

  app.get('/rooms', (_req, res) => {
    res.json({ count: rooms.size })
  })

  // Static frontend (production): dist/ + SPA fallback
  if (IS_PRODUCTION) {
    app.use(express.static(path.join(ROOT_DIR, 'dist')))
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(ROOT_DIR, 'dist', 'index.html'))
    })
  }

  return app
}
