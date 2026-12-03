import { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react'
import StartPage from './pages/StartPage'
import { useSocket } from './hooks/useSocket'
import { rejoinCandidates, clearSession, forgetRoom } from './game/session'
import { syncServerClock } from './game/serverClock'
import ConnectionAlert from './components/ConnectionAlert'

// Loaded on demand (code splitting): the start and lobby screens don't need
// the game screens or the charts library (own 'charts' chunk, vite.config.js).
// The lobby is its own chunk too (form, room code and toggle components), so
// the start page loads only what it shows; it is fetched in the background
// when the browser is idle and on hover/focus of Create/Join (prefetchLobby).
const loadLobbyPage = () => import('./pages/LobbyPage')
const LobbyPage = lazy(loadLobbyPage)
const prefetchLobby = () => { loadLobbyPage().catch(() => {}) }
const loadGamePage = () => import('./pages/GamePage')
const GamePage = lazy(loadGamePage)
const EndPage = lazy(() => import('./pages/EndPage'))
const AdminPage = lazy(() => import('./pages/AdminPage'))

// Join link from the lobby QR code: <origin>/?code=ABCD opens the join form
// with the room code filled in. Read once when the app loads; the parameter is
// then removed from the address bar (a reload doesn't reopen the join form).
function readJoinCode() {
  try {
    const params = new URLSearchParams(window.location.search)
    const code = (params.get('code') || '').toUpperCase().replace(/[^A-Z]/g, '')
    if (!params.has('code')) return null
    params.delete('code')
    const q = params.toString()
    window.history.replaceState(window.history.state, '', window.location.pathname + (q ? `?${q}` : '') + window.location.hash)
    return code.length === 4 ? code : null
  } catch { return null }
}
const JOIN_CODE = typeof window !== 'undefined' ? readJoinCode() : null

const pageFallback = (
    <div className="w-full min-h-dvh bg-gradient-to-br from-blue-900 to-blue-950 text-blue-200 flex items-center justify-center text-sm">
        Loading…
    </div>
)

function App() {
  const { socket, connected } = useSocket()
  const [gameState, setGameState] = useState(null)
  const [phase, setPhase] = useState(JOIN_CODE ? 'lobby' : 'start')
  const [lobbyView, setLobbyView] = useState(JOIN_CODE ? 'join' : 'create')
  // Room code from the join link (pre-fills the join form until used once)
  const [prefillCode, setPrefillCode] = useState(JOIN_CODE)
  const [adminReturnPhase, setAdminReturnPhase] = useState('start')
  const [mySlotIndex, setMySlotIndex] = useState(null)
  const [roomCode, setRoomCode] = useState(null)
  // Slot of the current host in a running game (shows "End game" to the host)
  const [hostSlotIndex, setHostSlotIndex] = useState(null)
  // Rejoin after a lost connection (see src/game/session.js)
  const [gameKey, setGameKey] = useState(0)            // remounts GamePage after a rejoin
  const [rejoinWaiting, setRejoinWaiting] = useState(false)
  const [notice, setNotice] = useState(null)           // { kind: 'ok' | 'warn', text }
  // The game screen switches to the end screen as soon as the game state is
  // 'ende' (e.g. after "View final results"); derived, not copied into state.
  const shownPhase = phase === 'game' && gameState?.phase === 'ende' ? 'ended' : phase
  const phaseRef = useRef(shownPhase)
  useEffect(() => { phaseRef.current = shownPhase }, [shownPhase])
  // In the lobby, fetch the game screen in the background so the game starts without a delay
  useEffect(() => { if (shownPhase === 'lobby') loadGamePage() }, [shownPhase])
  // On the start page, fetch the lobby once the browser is idle
  useEffect(() => {
    if (shownPhase !== 'start') return
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(prefetchLobby, { timeout: 3000 })
      return () => window.cancelIdleCallback(id)
    }
    const t = setTimeout(prefetchLobby, 1500)
    return () => clearTimeout(t)
  }, [shownPhase])

  // Stable callbacks (LobbyPage subscribes its socket listeners with them)
  const handleGameStart = useCallback((serverGS, slotIndex, rCode, hostSlot) => {
    setMySlotIndex(slotIndex)
    setHostSlotIndex(hostSlot)
    setRoomCode(rCode)
    setGameState({ ...serverGS, playerIndex: slotIndex })
    setPhase('game')
  }, [])
  const goToStart = useCallback(() => { setPrefillCode(null); setPhase('start') }, [])

  function handleRestart() {
    clearSession()
    if (roomCode) forgetRoom(roomCode)
    setGameState(null)
    setMySlotIndex(null)
    setRoomCode(null)
    setPhase('start')
  }

  // "Leave game" (confirmed): the server hands the team to the AI for good
  // (voluntary leave, no rejoin); the game goes on for the others.
  function handleLeaveGame() {
    if (socket && roomCode) socket.emit('leave-room', { roomCode })
    clearSession()
    if (roomCode) forgetRoom(roomCode)
    setGameState(null)
    setMySlotIndex(null)
    setRoomCode(null)
    setHostSlotIndex(null)
    setRejoinWaiting(false)
    setPhase('start')
  }

  // "End game" (host, confirmed): the server ends the game for everyone and
  // sends the end state (game-ended), which opens the end dashboard.
  function handleEndGame() {
    if (socket && roomCode) socket.emit('end-game', { roomCode })
  }

  function handleOpenAdmin() {
    setAdminReturnPhase(shownPhase)
    setPhase('admin')
  }

  useEffect(() => {
    if (!socket) return

    function onRoundComplete({ gameState: gs }) {
      if (!roomCode) return
      if (import.meta.env.DEV) {
        console.log('round-complete received:', gs)
        console.log('verlauf in new gameState:', gs.verlauf)
      }
      // Merge server state into React state, preserving client-only playerIndex.
      // verlauf fallback guards against any edge case where server sends empty array.
      setGameState(prev => ({
        ...gs,
        playerIndex: prev?.playerIndex ?? null,
        verlauf: gs.verlauf?.length ? gs.verlauf : (prev?.verlauf ?? []),
      }))
    }

    function onGameEnded({ gameState: gs }) {
      if (!roomCode) return
      // The session is kept: a reload of this tab shows the results again
      // (the server keeps ended rooms for 30 min). "Play Again" forgets it.
      setGameState(prev => ({ ...gs, playerIndex: prev?.playerIndex ?? null }))
      setPhase('ended')
    }

    function onHostChanged({ hostSlotIndex: slot }) {
      if (!roomCode) return
      setHostSlotIndex(slot ?? null)
    }

    socket.on('round-complete', onRoundComplete)
    socket.on('game-ended', onGameEnded)
    socket.on('host-changed', onHostChanged)
    return () => {
      socket.off('round-complete', onRoundComplete)
      socket.off('game-ended', onGameEnded)
      socket.off('host-changed', onHostChanged)
    }
  }, [socket, roomCode])

  // ── Rejoin: on every (re)connect, offer the stored sessions to the server ──
  useEffect(() => {
    if (!socket) return
    let triedOwnToken = null
    function tryRejoin() {
      const sessions = rejoinCandidates()
      triedOwnToken = sessions.find(x => x.takeover)?.token ?? null
      if (sessions.length > 0) socket.emit('rejoin-room', { sessions })
    }
    function onRejoined({ roomCode: code, slotIndex, gameState: gs, alreadySubmitted, ended, serverNow: sNow, hostSlotIndex: hostSlot }) {
      syncServerClock(sNow)
      setMySlotIndex(slotIndex)
      setHostSlotIndex(hostSlot ?? null)
      setRoomCode(code)
      setGameState({ ...gs, playerIndex: slotIndex })
      setRejoinWaiting(!!alreadySubmitted)
      setGameKey(k => k + 1)
      setPhase('game') // an ended game's state (phase 'ende') shows the end screen
      setNotice({ kind: 'ok', text: ended
        ? 'Results restored.'
        : alreadySubmitted
        ? 'Reconnected – your team is back. Your decision for this round was kept.'
        : 'Reconnected – your team is back under your control.' })
    }
    function onRejoinFailed() {
      // Forget only the token that was offered (a new room may exist by now)
      if (triedOwnToken) clearSession(triedOwnToken)
      // Still on the game screen of a game we can't return to: don't hang there
      if (phaseRef.current !== 'game') return
      setNotice({ kind: 'warn', text: 'Connection lost – your team is now played by the AI.' })
      setPhase('start')
    }
    function onKicked({ reason } = {}) {
      if (phaseRef.current !== 'game') return
      setNotice({ kind: 'warn', text: reason || 'You were removed from the game.' })
      setPhase('start')
    }
    socket.on('connect', tryRejoin)
    socket.on('rejoined', onRejoined)
    socket.on('rejoin-failed', onRejoinFailed)
    socket.on('kicked', onKicked)
    if (socket.connected) tryRejoin()
    return () => {
      socket.off('connect', tryRejoin)
      socket.off('rejoined', onRejoined)
      socket.off('rejoin-failed', onRejoinFailed)
      socket.off('kicked', onKicked)
    }
  }, [socket])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), notice.kind === 'ok' ? 4000 : 8000)
    return () => clearTimeout(t)
  }, [notice])

  // One-off notices (rejoined / rejoin failed), same texts and timeouts as before
  const noticeBanner = notice && (
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 w-max max-w-[calc(100vw-1.5rem)]">
      <ConnectionAlert kind={notice.kind} title={notice.text} />
    </div>
  )

  if (shownPhase === 'admin') {
    return (
      <Suspense fallback={pageFallback}>
        <AdminPage onBack={() => setPhase(adminReturnPhase)} />
      </Suspense>
    )
  }

  return (
    <div className="w-full min-h-dvh">
      {noticeBanner}
      {shownPhase === 'start' && (
        <StartPage
          connected={connected}
          onCreateGame={() => { setLobbyView('create'); setPhase('lobby') }}
          onJoinGame={() => { setLobbyView('join'); setPhase('lobby') }}
          onOpenAdmin={handleOpenAdmin}
          onPrefetchLobby={prefetchLobby}
        />
      )}
      <Suspense fallback={pageFallback}>
      {shownPhase === 'lobby' && (
        <LobbyPage
          socket={socket}
          connected={connected}
          initialView={lobbyView}
          initialJoinCode={prefillCode ?? ''}
          onStart={handleGameStart}
          onBack={goToStart}
        />
      )}
      {shownPhase === 'game' && gameState && (
        <GamePage
          key={gameKey}
          initialWaitingForServer={rejoinWaiting}
          gameState={gameState}
          setGameState={setGameState}
          socket={socket}
          connected={connected}
          mySlotIndex={mySlotIndex}
          roomCode={roomCode}
          onLeaveGame={handleLeaveGame}
          isHost={mySlotIndex != null && hostSlotIndex === mySlotIndex}
          onEndGame={handleEndGame}
        />
      )}
      {shownPhase === 'ended' && gameState && (
        <EndPage gameState={gameState} mySlotIndex={mySlotIndex} onRestart={handleRestart} />
      )}
      </Suspense>
    </div>
  )
}

export default App
