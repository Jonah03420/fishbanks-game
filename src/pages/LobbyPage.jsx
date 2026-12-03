import { useState, useEffect, lazy, Suspense } from 'react'
import { REGEXP_ONLY_CHARS } from 'input-otp'
import { QRCodeSVG } from 'qrcode.react'
import { ArrowRight, Bot, BookOpen, Check, Clock, Copy, Crown, Settings, Share2, Star, User } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Spinner } from '@/components/ui/spinner'
import { Input } from '@/components/ui/input'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp'
import ConnectionStatus from '../components/ConnectionStatus'
import InfoTip from '../components/InfoTip'
import SettingToggle from '../components/SettingToggle'
import { saveSession, clearSession } from '../game/session'
import { shipCount } from '../game/listingFormat'
import { getAdminSettings, hasNonDefaultSettings, toRoomSettings, fromRoomSettings } from '../game/adminSettings'

// Instructor Settings, opened from the waiting room on top of the lobby (the
// lobby stays mounted, so the room and its socket listeners are kept)
const AdminPage = lazy(() => import('./AdminPage'))

const COLOR_HEX = {
  red: '#ef4444', yellow: '#eab308', green: '#22c55e',
  blue: '#3b82f6', purple: '#a855f7', orange: '#f97316'
}

// Information modes (src/game/visibility.js); 'full' is the default
const INFO_MODE_OPTIONS = [
  ['full', 'Full information', 'Every team sees the fish stock and all teams\' results'],
  ['hidden', 'Original (hidden stock)', 'As in the MIT original: teams only see their own catch per ship; stock and other teams\' catches and balances are revealed at the end'],
]
const infoModeLabel = mode => (INFO_MODE_OPTIONS.find(([v]) => v === (mode ?? 'full')) ?? INFO_MODE_OPTIONS[0])[1]

function ColorDot({ color, className = 'w-4 h-4' }) {
  return <span className={`inline-block ${className} rounded-full shrink-0`} style={{ backgroundColor: COLOR_HEX[color] || '#6b7280' }} />
}

function SlotList({ slots, mySlotIndex, hostSlotIndex }) {
  return (
    <ul className="space-y-2">
      {slots.map(slot => (
        <li key={slot.slotIndex}
          className={`flex items-center gap-3 rounded-xl px-4 py-3 min-h-14 ${
            slot.isAI
              ? 'bg-white/5 border border-dashed border-white/20 text-blue-200'
              : 'bg-white/10 border border-white/10'
          }`}>
          <ColorDot color={slot.color} />
          <span className="flex-1 min-w-0 font-medium truncate">
            {slot.name}
            {slot.slotIndex === mySlotIndex && !slot.isAI && (
              <span className="text-xs text-blue-200 ml-2">(You)</span>
            )}
          </span>
          <span className="flex items-center gap-1.5 shrink-0">
            {slot.slotIndex === hostSlotIndex && !slot.isAI && (
              <Badge className="bg-highlight-fill text-white"><Crown aria-hidden="true" />Host</Badge>
            )}
            {slot.isAI
              ? <Badge variant="outline" className="border-white/25 text-blue-200"><Bot aria-hidden="true" />AI</Badge>
              : <Badge className="bg-primary text-white"><User aria-hidden="true" />Human</Badge>
            }
          </span>
        </li>
      ))}
    </ul>
  )
}

// top: content starts at the top (waiting room) instead of being centred vertically
function OceanBg({ children, wide = false, top = false }) {
  return (
    <div className={`w-full min-h-dvh bg-gradient-to-br from-blue-900 to-blue-950 text-white flex justify-center overflow-hidden relative py-4 sm:py-10 ${top ? 'items-start' : 'items-center'}`}>
      {/* Glows */}
      <div className="absolute top-1/4 left-1/5 w-[500px] h-[500px] bg-cyan-400/[0.08] rounded-full blur-3xl pointer-events-none"/>
      <div className="absolute bottom-1/3 right-1/5 w-80 h-80 bg-blue-300/[0.07] rounded-full blur-2xl pointer-events-none"/>
      <div className="absolute top-2/3 left-1/2 w-64 h-64 bg-sky-300/[0.05] rounded-full blur-3xl pointer-events-none -translate-x-1/2"/>
      {/* Bubbles */}
      <div className="absolute bottom-24 left-24 w-2.5 h-2.5 bg-cyan-300/40 rounded-full bubble-float pointer-events-none" style={{animationDelay:'-6s'}}/>
      <div className="absolute bottom-40 left-52 w-3.5 h-3.5 bg-blue-300/30 rounded-full bubble-float pointer-events-none" style={{animationDelay:'-4.2s'}}/>
      <div className="absolute bottom-20 left-1/3 w-2 h-2 bg-cyan-200/40 rounded-full bubble-float pointer-events-none" style={{animationDelay:'-2.1s'}}/>
      <div className="absolute bottom-32 right-48 w-4 h-4 bg-blue-400/25 rounded-full bubble-float pointer-events-none" style={{animationDelay:'-5.4s'}}/>
      <div className="absolute bottom-16 right-28 w-2.5 h-2.5 bg-cyan-300/35 rounded-full bubble-float pointer-events-none" style={{animationDelay:'-3.3s'}}/>
      <div className="absolute bottom-48 left-16 w-3 h-3 bg-blue-200/30 rounded-full bubble-float pointer-events-none" style={{animationDelay:'-1.5s'}}/>
      <div className="absolute bottom-60 right-1/3 w-2 h-2 bg-sky-300/30 rounded-full bubble-float pointer-events-none" style={{animationDelay:'-0.8s'}}/>
      {/* Waves */}
      <div className="absolute bottom-0 left-0 right-0 h-20 overflow-hidden pointer-events-none">
        <svg viewBox="0 0 2400 80" preserveAspectRatio="none" className="w-[200%] h-full wave-shift" style={{opacity:0.20}}>
          <path d="M0,40 C200,70 400,10 600,40 C800,70 1000,10 1200,40 C1400,70 1600,10 1800,40 C2000,70 2200,10 2400,40 L2400,80 L0,80 Z" fill="#7dd3fc"/>
        </svg>
      </div>
      {/* Card — z-10 keeps it above bubbles */}
      <div className={`relative z-10 w-full px-3 sm:px-8 lg:px-16 ${wide ? 'max-w-[1300px]' : 'max-w-[1100px]'} mx-auto`}>
        {children}
      </div>
    </div>
  )
}

// Info and form side by side on desktop (lg), stacked on phones and tablets
function SplitCard({ children }) {
  return (
    <Card className="flex-col lg:flex-row gap-0 py-0 rounded-2xl bg-transparent ring-white/10 shadow-2xl text-base">
      {children}
    </Card>
  )
}

// Main call to action (Create Room, Join Room, Start Game): label + arrow
function ActionButton({ children, ...props }) {
  return (
    <Button {...props} className="h-auto w-full justify-between py-4 px-6 rounded-xl text-base font-bold shadow-lg transition-all hover:-translate-y-0.5 hover:bg-teal-800 disabled:hover:translate-y-0">
      <span>{children}</span>
      <ArrowRight className="size-5 text-teal-100" aria-hidden="true" />
    </Button>
  )
}

// "← Back" / "← Leave Room" (text kept as it is; the browser checks click it)
function BackButton({ children, ...props }) {
  return (
    <Button variant="ghost" {...props} className="w-full h-11 text-sm text-muted-foreground hover:text-white">
      {children}
    </Button>
  )
}

// Room code: 4 letter boxes (auto-advance, paste, always uppercase)
const toCode = v => v.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4)
function RoomCodeInput({ id, value, onChange, onEnter }) {
  return (
    <InputOTP
      id={id}
      maxLength={4}
      pattern={REGEXP_ONLY_CHARS}
      value={value}
      onChange={v => onChange(toCode(v))}
      pasteTransformer={toCode}
      onKeyDown={e => e.key === 'Enter' && onEnter()}
      inputMode="text"
      autoCapitalize="characters"
      autoComplete="off"
      placeholder="ABCD"
      aria-describedby={`${id}-hint`}
      containerClassName="justify-center"
    >
      <InputOTPGroup className="gap-2 sm:gap-3">
        {[0, 1, 2, 3].map(i => (
          <InputOTPSlot key={i} index={i}
            className="size-14 sm:size-16 rounded-xl! border! border-white/25 bg-white/10! text-3xl font-bold uppercase data-[active=true]:border-ring" />
        ))}
      </InputOTPGroup>
    </InputOTP>
  )
}

// Copies the room code; "Copied" for 2 s (also announced, aria-live)
function CopyCodeButton({ code }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(t)
  }, [copied])
  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
    } catch { /* no clipboard access (insecure origin, denied): nothing to show */ }
  }
  return (
    <div className="flex flex-col items-center gap-1">
      <Button variant="secondary" size="icon" onClick={copy} aria-label="Copy room code" title="Copy room code"
        className="size-12 rounded-xl ring-1 ring-white/15 hover:bg-blue-800">
        {copied ? <Check className="size-5 text-good" aria-hidden="true" /> : <Copy className="size-5" aria-hidden="true" />}
      </Button>
      <span aria-live="polite" className="text-xs text-good h-4">{copied ? 'Copied' : ''}</span>
    </div>
  )
}

// Join link of the room as a QR code (App.jsx reads ?code= and opens the
// join form with the code filled in). Dark modules on white with a quiet
// zone, so phone cameras read it on the dark page.
// (Not a clickable link: opening it here would take the host out of the room.)
const joinUrl = code => `${window.location.origin}/?code=${encodeURIComponent(code)}`
function JoinQrCode({ code }) {
  const url = joinUrl(code)
  return (
    <figure className="flex flex-col items-center gap-1 shrink-0">
      <div className="rounded-xl bg-white p-2">
        <QRCodeSVG value={url} size={112} marginSize={0} level="M" title={`QR code to join room ${code}: ${url}`} role="img" />
      </div>
      <figcaption className="text-xs text-muted-foreground">Scan to join</figcaption>
    </figure>
  )
}

// A lobby setting: caption + (i) tooltip, then the options
function LobbySetting({ id, label, tip, children }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 mb-2">
        <span id={id} className="text-label">{label}</span>
        <InfoTip label={label}>{tip}</InfoTip>
      </div>
      {children}
    </div>
  )
}

function FormError({ children }) {
  return (
    <FieldError className="bg-red-500/20 border border-red-400/30 rounded-xl p-3 text-red-200 text-sm text-center mb-4">
      {children}
    </FieldError>
  )
}

// initialJoinCode: room code from the join link (QR code), pre-fills the join form
export default function LobbyPage({ socket, connected, onStart, onBack, initialView = 'create', initialJoinCode = '' }) {
  const [view, setView] = useState(initialView)
  const [playerName, setPlayerName] = useState('')
  const [joinCode, setJoinCode] = useState(() => toCode(initialJoinCode))
  const [error, setError] = useState('')
  const [room, setRoom] = useState(null)
  const [mySlotIndex, setMySlotIndex] = useState(null)
  const [adminOpen, setAdminOpen] = useState(false)
  // Derived from the server, so a host handover (Abschnitt 4.2) shows up here.
  const isHost = room != null && mySlotIndex != null && room.hostSlotIndex === mySlotIndex

  useEffect(() => {
    if (!socket) return

    function onRoomCreated({ slotIndex, sessionToken, room: r }) {
      saveSession(r.code, sessionToken)
      setRoom(r); setMySlotIndex(slotIndex); setError(''); setView('waiting')
    }
    function onRoomJoined({ slotIndex, sessionToken, room: r }) {
      saveSession(r.code, sessionToken)
      setRoom(r); setMySlotIndex(slotIndex); setError(''); setView('waiting')
    }
    function onRoomUpdated({ room: r }) {
      setRoom(prev => prev?.code === r.code ? r : prev)
    }
    function onServerError({ code, message }) {
      // A double-click on "Join" lands here; the first join already succeeded.
      if (code === 'ALREADY_IN_ROOM') return
      setError(message)
    }
    function onKicked() {
      setRoom(null); setMySlotIndex(null); onBack()
    }
    function onGameStarted({ gameState: gs, slotIndex: si, hostSlotIndex }) {
      onStart(gs, si ?? mySlotIndex, room?.code, hostSlotIndex ?? null)
    }

    socket.on('room-created', onRoomCreated)
    socket.on('room-joined', onRoomJoined)
    socket.on('room-updated', onRoomUpdated)
    socket.on('error', onServerError)
    socket.on('kicked', onKicked)
    socket.on('game-started', onGameStarted)
    return () => {
      socket.off('room-created', onRoomCreated)
      socket.off('room-joined', onRoomJoined)
      socket.off('room-updated', onRoomUpdated)
      socket.off('error', onServerError)
      socket.off('kicked', onKicked)
      socket.off('game-started', onGameStarted)
    }
  }, [socket, onBack, onStart, mySlotIndex, room])

  function doCreate() {
    if (!socket || !connected) { setError('Not connected to server.'); return }
    setError('')
    // The Instructor Settings of this device (AdminPage.jsx / adminSettings.js;
    // untouched = exactly the server defaults). The server validates every
    // value and fills missing ones with GAME_CONFIG defaults (server/rooms.js).
    socket.emit('create-room', { playerName: playerName.trim() || 'Player 1', settings: toRoomSettings(getAdminSettings()) })
  }

  function doJoin() {
    if (!socket || !connected) { setError('Not connected to server.'); return }
    setError('')
    const code = joinCode.toUpperCase().replace(/[^A-Z]/g, '')
    if (code.length !== 4) { setError('Please enter a 4-letter code.'); return }
    socket.emit('join-room', { playerName: playerName.trim() || 'Player', roomCode: code })
  }

  function changeSetting(key, value) {
    if (!room || !socket) return
    socket.emit('update-settings', { roomCode: room.code, settings: { [key]: value } })
  }

  // Saved in the waiting room: apply the Instructor Settings to this room
  function applyAdminSettings(adminSettings) {
    if (!room || !socket) return
    socket.emit('update-settings', { roomCode: room.code, settings: toRoomSettings(adminSettings) })
  }

  function doLeave() {
    if (room && socket) socket.emit('leave-room', { roomCode: room.code })
    clearSession()
    setRoom(null); setMySlotIndex(null); onBack()
  }

  function doStartGame() {
    if (!socket || !connected) { setError('Not connected to server.'); return }
    if (!room?.code) { setError('Room not found.'); return }
    socket.emit('start-game', { roomCode: room.code })
  }

  const featureCard = (Icon, title, desc, accent = 'cyan') => (
    <div className="flex gap-3 bg-white/[0.06] rounded-xl p-3 sm:p-4 border border-white/[0.05]">
      <div className={`size-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${accent === 'cyan' ? 'bg-cyan-500/20 text-cyan-300' : 'bg-blue-500/20 text-blue-200'}`}>
        <Icon className="size-4" aria-hidden="true" />
      </div>
      <div>
        <div className="font-semibold text-sm text-white mb-0.5">{title}</div>
        <div className="text-muted-foreground text-xs leading-relaxed">{desc}</div>
      </div>
    </div>
  )

  // ── create ──────────────────────────────────────────────────────────────────
  if (view === 'create') return (
    <OceanBg>
      <SplitCard>
        {/* Left — info */}
        <div className="flex-1 min-w-0 flex flex-col justify-center px-5 sm:px-10 lg:px-12 py-6 sm:py-8 lg:py-12 bg-white/[0.03]">
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold mb-3">Create Room</h2>
          <p className="text-muted-foreground text-base sm:text-lg mb-6 lg:mb-8 max-w-lg leading-relaxed">
            Open a room as host, invite teams, and start the game when everyone is ready.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {featureCard(Bot, 'AI fills empty slots', 'No need to wait for all players.')}
            {featureCard(Clock, 'Configure first', 'Set rounds, AI difficulty and fleet.')}
            {featureCard(Share2, 'Share the room code', 'Players join from any device.')}
            {featureCard(Star, 'You control the start', 'Start once everyone is ready.')}
          </div>
        </div>

        {/* Right — form */}
        <div className="w-full lg:w-[380px] lg:flex-none flex flex-col justify-center px-5 sm:px-10 py-6 sm:py-8 lg:py-12 bg-blue-950/50 border-t lg:border-t-0 lg:border-l border-white/10">
          <div className="flex justify-end mb-4 lg:mb-8">
            <ConnectionStatus connected={connected} />
          </div>

          <Field className="mb-8" data-invalid={!!error || undefined}>
            <FieldLabel htmlFor="create-name" className="text-muted-foreground">Your Name</FieldLabel>
            <Input
              id="create-name"
              type="text"
              autoComplete="nickname"
              value={playerName}
              onChange={e => setPlayerName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && doCreate()}
              placeholder="Player 1"
              maxLength={20}
              className="h-12 rounded-xl px-4 text-base md:text-base bg-white/10! border-white/20 placeholder:text-blue-200/80"
            />
          </Field>

          {error && <FormError>{error}</FormError>}

          {hasNonDefaultSettings() && (
            <p className="text-highlight text-xs mb-3 flex items-center gap-1.5">
              <Settings className="size-3.5" aria-hidden="true" />
              Your Instructor Settings will be used for this room.
            </p>
          )}

          <div className="flex flex-col gap-3">
            <ActionButton onClick={doCreate} disabled={!connected}>Create Room</ActionButton>
            <BackButton onClick={onBack}>← Back</BackButton>
          </div>
        </div>
      </SplitCard>
    </OceanBg>
  )

  // ── join ────────────────────────────────────────────────────────────────────
  if (view === 'join') return (
    <OceanBg>
      <SplitCard>
        {/* Left — info */}
        <div className="flex-1 min-w-0 flex flex-col justify-center px-5 sm:px-10 lg:px-12 py-6 sm:py-8 lg:py-12 bg-white/[0.03]">
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold mb-3">Join Room</h2>
          <p className="text-muted-foreground text-base sm:text-lg mb-6 lg:mb-8 max-w-lg leading-relaxed">
            Enter the 4-letter code that the host shared with you to join the session.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {featureCard(BookOpen, 'Where is the code?', 'The host sees it right after creating the room.', 'blue')}
            {featureCard(Clock, 'Host controls the start', 'Once you join, wait for the host to begin the game.', 'blue')}
          </div>
        </div>

        {/* Right — form */}
        <div className="w-full lg:w-[380px] lg:flex-none flex flex-col justify-center px-5 sm:px-10 py-6 sm:py-8 lg:py-12 bg-blue-950/50 border-t lg:border-t-0 lg:border-l border-white/10">
          <div className="flex justify-end mb-4 lg:mb-8">
            <ConnectionStatus connected={connected} />
          </div>

          <div className="flex flex-col gap-5 mb-8">
            <Field>
              <FieldLabel htmlFor="join-name" className="text-muted-foreground">Your Name</FieldLabel>
              <Input
                id="join-name"
                type="text"
                autoComplete="nickname"
                value={playerName}
                onChange={e => setPlayerName(e.target.value)}
                placeholder="Player 2"
                maxLength={20}
                className="h-12 rounded-xl px-4 text-base md:text-base bg-white/10! border-white/20 placeholder:text-blue-200/80"
              />
            </Field>
            <Field data-invalid={!!error || undefined}>
              <FieldLabel htmlFor="join-code" className="text-muted-foreground">Room Code</FieldLabel>
              <RoomCodeInput id="join-code" value={joinCode} onChange={setJoinCode} onEnter={doJoin} />
              <FieldDescription id="join-code-hint" className="text-center text-muted-foreground text-xs">4 letters – paste works too</FieldDescription>
            </Field>
            {error && <FormError>{error}</FormError>}
          </div>

          <div className="flex flex-col gap-3">
            <ActionButton onClick={doJoin} disabled={!connected}>Join Room</ActionButton>
            <BackButton onClick={onBack}>← Back</BackButton>
          </div>
        </div>
      </SplitCard>
    </OceanBg>
  )

  // ── waiting ──────────────────────────────────────────────────────────────────
  if (view === 'waiting' && room && adminOpen && isHost) return (
    <Suspense fallback={null}>
      <AdminPage
        onBack={() => setAdminOpen(false)}
        onSave={applyAdminSettings}
        initialSettings={fromRoomSettings(room.settings)}
        minTeams={Math.max(2, ...room.slots.filter(sl => !sl.isAI).map(sl => sl.slotIndex + 1))}
      />
    </Suspense>
  )

  if (view === 'waiting' && room) {
    const s = room.settings
    const humanCount = room.slots.filter(sl => !sl.isAI).length
    const aiCount = room.slots.filter(sl => sl.isAI).length
    // Slots taken by players can't be removed (server enforces this too)
    const minTeams = Math.max(2, ...room.slots.filter(sl => !sl.isAI).map(sl => sl.slotIndex + 1))

    return (
      <OceanBg wide top>
        <SplitCard>
          {/* Left — room code + players */}
          <div className="flex-1 min-w-0 flex flex-col justify-start px-5 sm:px-10 lg:px-12 py-6 sm:py-8 lg:py-12 bg-white/[0.03]">
            <div className="mb-6 lg:mb-8">
              <p className="text-label mb-3">
                {isHost ? 'Room code — share with participants' : 'You joined — Room code'}
              </p>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-4 mb-2">
                <div className="flex items-center gap-3">
                  <div className="bg-white/10 border border-white/20 rounded-2xl px-6 sm:px-10 py-4 sm:py-5 inline-block">
                    <div className="text-5xl sm:text-6xl font-bold tracking-widest font-mono">{room.code}</div>
                  </div>
                  <CopyCodeButton code={room.code} />
                </div>
                <JoinQrCode code={room.code} />
              </div>
              <p className="text-muted-foreground text-xs mt-2">Share this code or the QR code with other players</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground font-medium mb-3">
                Players ({humanCount} human · {aiCount} AI)
              </p>
              <SlotList slots={room.slots} mySlotIndex={mySlotIndex} hostSlotIndex={room.hostSlotIndex} />
            </div>
          </div>

          {/* Right — settings or waiting */}
          <div className="w-full lg:w-[420px] lg:flex-none flex flex-col px-5 sm:px-10 py-6 sm:py-8 lg:py-10 bg-blue-950/50 border-t lg:border-t-0 lg:border-l border-white/10 gap-4 justify-start">
            <div className="flex items-start justify-between gap-2 mb-2">
              <div>
                <h2 className="text-2xl font-bold">
                  {isHost ? 'Game Settings' : 'Waiting for Host'}
                </h2>
                <p className="text-muted-foreground text-sm mt-1">
                  {isHost ? 'Configure before starting.' : 'The host will start the game soon.'}
                </p>
              </div>
              <ConnectionStatus connected={connected} />
            </div>

            {isHost ? (
              <>
                <LobbySetting id="lobby-teams" label="Teams"
                  tip="How many teams play. Free slots are played by the AI; slots already taken by players can't be removed.">
                  <SettingToggle aria-labelledby="lobby-teams" className="grid grid-cols-5"
                    value={s.numTeams} onChange={v => changeSetting('numTeams', v)}
                    options={[2, 3, 4, 5, 6].map(n => ({
                      value: n, label: String(n), disabled: n < minTeams,
                      title: n < minTeams ? 'Slot taken by a player' : `${n} teams (free slots are played by AI)`,
                    }))} />
                </LobbySetting>
                <LobbySetting id="lobby-rounds" label="Rounds"
                  tip="Game length: the game ends after this many rounds. Each round, every team decides where its ships fish.">
                  <SettingToggle aria-labelledby="lobby-rounds" className="grid grid-cols-3"
                    value={s.maxRounds} onChange={v => changeSetting('maxRounds', v)}
                    options={[10, 15, 20].map(r => ({ value: r, label: String(r) }))} />
                </LobbySetting>
                <LobbySetting id="lobby-ai-difficulty" label="AI Difficulty"
                  tip="Easy: plausible but deliberately not optimal choices (at most one new ship per round). Hard: weighs expected profit per zone, watches the stock trend and cuts back its fleet when the stock drops fast.">
                  <SettingToggle aria-labelledby="lobby-ai-difficulty" className="grid grid-cols-2"
                    value={s.aiDifficulty} onChange={v => changeSetting('aiDifficulty', v)}
                    options={[
                      { value: 'easy', label: 'Easy' },
                      { value: 'hard', label: 'Hard', activeClass: 'data-[state=on]:bg-orange-700 data-[state=on]:hover:bg-orange-700' },
                    ]} />
                </LobbySetting>
                <LobbySetting id="lobby-information" label="Information"
                  tip={<>{INFO_MODE_OPTIONS.map(([val, lbl, hint]) => <span key={val} className="block"><b>{lbl}:</b> {hint}.</span>)}</>}>
                  <SettingToggle aria-labelledby="lobby-information" className="grid grid-cols-2" itemClassName="text-xs h-auto min-h-11 py-2 whitespace-normal"
                    value={s.infoMode ?? 'full'} onChange={v => changeSetting('infoMode', v)}
                    options={INFO_MODE_OPTIONS.map(([val, lbl, hint]) => ({
                      value: val, label: lbl, title: hint,
                      activeClass: val === 'hidden' ? 'data-[state=on]:bg-highlight-fill data-[state=on]:hover:bg-highlight-fill' : undefined,
                    }))} />
                </LobbySetting>
                <LobbySetting id="lobby-starting-balance" label="Starting Balance"
                  tip="Money each team starts with. Ships, operating costs and auctions are paid from it.">
                  <SettingToggle aria-labelledby="lobby-starting-balance" className="grid grid-cols-3" itemClassName="text-xs"
                    value={s.startingBalance} onChange={v => changeSetting('startingBalance', v)}
                    options={[3000, 5000, 8000].map(n => ({ value: n, label: <>{(n / 1000).toLocaleString()}&nbsp;k€</> }))} />
                </LobbySetting>
                <LobbySetting id="lobby-starting-fleet" label="Starting Fleet"
                  tip="Ships each team owns at the start of the game.">
                  <SettingToggle aria-labelledby="lobby-starting-fleet" className="grid grid-cols-3"
                    value={s.startingFleet} onChange={v => changeSetting('startingFleet', v)}
                    options={[2, 3, 5].map(n => ({ value: n, label: shipCount(n) }))} />
                </LobbySetting>
                <Button variant="ghost" onClick={() => setAdminOpen(true)} title="Opens the Instructor Settings; saving applies them to this room"
                  className="h-11 px-2 -ml-2 self-start text-xs text-muted-foreground hover:text-white">
                  <Settings aria-hidden="true" />
                  Instructor Settings
                </Button>
                <div className="flex flex-col gap-3 mt-2">
                  <ActionButton onClick={doStartGame} disabled={!connected}>Start Game</ActionButton>
                  <BackButton onClick={doLeave}>← Leave Room</BackButton>
                </div>
              </>
            ) : (
              <>
                <div className="bg-white/5 rounded-xl p-5 text-center border border-white/10">
                  <Spinner className="size-8 text-cyan-300 mx-auto mb-3" />
                  <p className="text-blue-200 text-sm font-medium">Waiting for host to start…</p>
                  <p className="text-muted-foreground text-xs mt-1">This page updates automatically.</p>
                </div>
                <div className="bg-white/[0.06] rounded-xl p-4 border border-white/[0.05]">
                  <div className="text-label mb-3">Game Settings</div>
                  <dl className="text-sm text-blue-200">
                    {[
                      ['Rounds', s.maxRounds],
                      ['AI difficulty', s.aiDifficulty === 'easy' ? 'Easy' : 'Hard'],
                      ['Information', infoModeLabel(s.infoMode)],
                      ['Starting balance', <>{s.startingBalance.toLocaleString()}&nbsp;€</>],
                      ['Starting fleet', shipCount(s.startingFleet)],
                    ].map(([k, v], i) => (
                      <div key={k}>
                        {i > 0 && <Separator className="my-1.5 bg-white/[0.06]" />}
                        <div className="flex justify-between gap-3"><dt>{k}</dt><dd className="font-semibold text-white text-right">{v}</dd></div>
                      </div>
                    ))}
                  </dl>
                </div>
                <div className="mt-auto">
                  <BackButton onClick={doLeave}>← Leave Room</BackButton>
                </div>
              </>
            )}
          </div>
        </SplitCard>
      </OceanBg>
    )
  }

  return null
}
