// Fish Banks server entry point (npm start / render.yaml: node server.js).
// Express + Socket.io; the modules live in server/:
//   config.js      environment and constants
//   http.js        Express app (health, static frontend)
//   rooms.js       in-memory room store, slots, cleanup
//   validation.js  client input checks       safety.js   socket/timer guards
//   gameState.js   initial game state        round.js    round processing
//   auction.js     live auction, AI bidders  session.js  leave / rejoin
//   io.js          Socket.io instance and shared emits
//   handlers/      socket events (lobby, game, auction)
// The game rules themselves are in src/game/ (shared with the client).
import http from 'node:http'
import process from 'node:process'
import { Server } from 'socket.io'
import { PORT, CORS_ORIGIN } from './server/config.js'
import { createApp } from './server/http.js'
import { setIo } from './server/io.js'
import { registerSocketHandlers } from './server/handlers/index.js'
import { startCleanup } from './server/rooms.js'

const app = createApp()
const httpServer = http.createServer(app)
const io = new Server(httpServer, {
  cors: {
    origin: CORS_ORIGIN,
    methods: ['GET', 'POST']
  }
})
setIo(io)
registerSocketHandlers(io)
startCleanup()

// Last resort: log instead of exiting. Room state is in memory only, so a crash
// would end every running session. Handlers are already guarded by safeOn().
process.on('uncaughtException', err => console.error('Uncaught exception:', err))
process.on('unhandledRejection', err => console.error('Unhandled rejection:', err))

httpServer.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error('Port already in use, try: $env:PORT=3003; node server.js')
    process.exit(1)
  }
})

httpServer.listen(PORT, () => {
  console.log(`Fish Banks Server running on port ${PORT}`)
  console.log('Cleanup interval started')
})
