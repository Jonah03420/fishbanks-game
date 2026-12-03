// Registers all socket event handlers for every new connection.
import { registerLobbyHandlers } from './lobby.js'
import { registerGameHandlers } from './game.js'
import { registerAuctionHandlers } from './auction.js'
import { registerAgreementHandlers } from './agreement.js'

export function registerSocketHandlers(io) {
  io.on('connection', socket => {
    registerLobbyHandlers(socket)
    registerGameHandlers(socket)
    registerAuctionHandlers(socket)
    registerAgreementHandlers(socket)
  })
}
