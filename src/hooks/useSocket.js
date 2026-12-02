import { useEffect, useState } from 'react'
import { io } from 'socket.io-client'

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL
  || (import.meta.env.DEV ? 'http://localhost:3002' : window.location.origin)

export function useSocket() {
  // One socket per app instance, created lazily; it connects in the effect
  // (so React StrictMode's mount → unmount → mount reconnects cleanly).
  const [socket] = useState(() => io(BACKEND_URL, {
    transports: ['websocket', 'polling'],
    autoConnect: false,
  }))
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    function onConnect() {
      console.log('Connected to server:', socket.id)
      setConnected(true)
    }
    function onDisconnect(reason) {
      console.log('Disconnected:', reason)
      setConnected(false)
    }
    function onConnectError(err) {
      console.error('Connection error:', err.message)
      setConnected(false)
    }

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('connect_error', onConnectError)
    socket.connect()

    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('connect_error', onConnectError)
      socket.disconnect()
    }
  }, [socket])

  return { socket, connected }
}
