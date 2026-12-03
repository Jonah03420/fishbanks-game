import { GAME_CONFIG } from '../game/fishLogic'
import { shipCount } from '../game/listingFormat'
import { ArrowRight, Bot, BookOpen, ChartLine, Settings, Waves } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import ConnectionStatus from '../components/ConnectionStatus'

// Feature tiles (start page); icons from lucide-react
const FEATURES = [
  { Icon: Waves, title: 'Shared Resource', text: "All teams fish from the same ocean. One team's greed becomes everyone's loss." },
  { Icon: Bot, title: 'AI fills empty slots', text: 'Missing players? AI teams fill open slots on Easy or Hard difficulty.' },
  { Icon: ChartLine, title: 'Live Analysis', text: "See every team's balance and fish stock in real time throughout the session." },
  { Icon: BookOpen, title: 'Learning Game', text: "Inspired by Hardin's Tragedy of the Commons. Can cooperation beat self-interest?" },
]

function FishLogo({ className }) {
  return (
    <svg className={className} viewBox="0 0 160 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Tail */}
      <path d="M28 50 L4 22 Q13 50 4 78 Z" fill="#0369a1"/>
      <path d="M28 50 L4 22 Q17 50 4 78 Z" fill="#38bdf8" opacity="0.45"/>
      {/* Body */}
      <ellipse cx="88" cy="50" rx="56" ry="34" fill="#0ea5e9"/>
      {/* Top highlight */}
      <ellipse cx="80" cy="38" rx="38" ry="16" fill="#7dd3fc" opacity="0.35"/>
      {/* Top fin */}
      <path d="M56 16 C64 2 88 0 98 16" fill="#0284c7"/>
      {/* Bottom fin */}
      <path d="M68 84 C74 98 90 100 96 84" fill="#0284c7" opacity="0.8"/>
      {/* Gill */}
      <path d="M92 26 Q86 50 92 74" stroke="#075985" strokeWidth="2" fill="none" strokeLinecap="round"/>
      {/* Eye */}
      <circle cx="118" cy="44" r="10" fill="white"/>
      <circle cx="119" cy="44" r="6.5" fill="#0c4a6e"/>
      <circle cx="119" cy="44" r="3" fill="#082f49"/>
      <circle cx="121" cy="41" r="2" fill="white"/>
      {/* Scale hints */}
      <path d="M68 42 Q78 36 88 42" stroke="#bae6fd" strokeWidth="1" fill="none" opacity="0.5"/>
      <path d="M58 50 Q68 44 78 50" stroke="#bae6fd" strokeWidth="1" fill="none" opacity="0.5"/>
      <path d="M78 56 Q88 50 98 56" stroke="#bae6fd" strokeWidth="1" fill="none" opacity="0.5"/>
    </svg>
  )
}

// onPrefetchLobby: fetch the lobby chunk early (hover / focus of Create, Join)
function StartPage({ connected, onCreateGame, onJoinGame, onOpenAdmin, onPrefetchLobby }) {
  return (
    // Phone/tablet: one column (fish, title, actions, features); desktop (lg):
    // fish, title and features + stats on the left, actions in a card on the
    // right; both columns centred together (no empty gap between them on wide
    // screens). Desktop grid rows: 1 fish (decoration, left only), 2 title,
    // 3 features + stats; the card spans rows 2–3, so its top lines up with
    // the title's top and its bottom with the stats table's bottom (title at
    // the top of its row, features at the bottom of theirs, card stretched).
    // Bottom padding ≥ the wave's height (h-20), so the wave never covers content.
    <div className="relative w-full min-h-dvh text-white bg-gradient-to-br from-blue-900 to-blue-950 overflow-hidden grid grid-cols-1 lg:grid-cols-[minmax(0,38rem)_24rem] lg:grid-rows-[auto_auto_auto] lg:content-center lg:justify-center lg:gap-x-10 xl:gap-x-20 lg:px-10 lg:pt-8 lg:pb-24 lg-short:pt-4 lg-short:pb-[5.5rem]">

      {/* Background decoration */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">

        {/* Background depth glows */}
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-cyan-400/[0.13] rounded-full blur-3xl pointer-events-none"/>
        <div className="absolute bottom-1/3 right-1/4 w-64 h-64 bg-blue-300/[0.10] rounded-full blur-2xl pointer-events-none"/>
        <div className="absolute top-1/2 left-1/2 w-80 h-80 bg-sky-300/[0.06] rounded-full blur-3xl pointer-events-none -translate-x-1/2 -translate-y-1/2"/>

        {/* Floating bubbles */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute bottom-20 left-16 w-2.5 h-2.5 bg-cyan-300/45 rounded-full bubble-float" style={{animationDelay:'-6s'}}/>
          <div className="absolute bottom-32 left-36 w-3.5 h-3.5 bg-blue-300/35 rounded-full bubble-float" style={{animationDelay:'-4.2s'}}/>
          <div className="absolute bottom-16 left-1/2 w-2 h-2 bg-cyan-200/45 rounded-full bubble-float" style={{animationDelay:'-2.1s'}}/>
          <div className="absolute bottom-40 right-32 w-4 h-4 bg-blue-400/30 rounded-full bubble-float" style={{animationDelay:'-5.4s'}}/>
          <div className="absolute bottom-24 right-20 w-2.5 h-2.5 bg-cyan-300/38 rounded-full bubble-float" style={{animationDelay:'-3.3s'}}/>
          <div className="absolute bottom-48 left-1/3 w-3 h-3 bg-blue-200/35 rounded-full bubble-float" style={{animationDelay:'-1.5s'}}/>
          <div className="absolute bottom-60 left-24 w-1.5 h-1.5 bg-cyan-400/40 rounded-full bubble-float" style={{animationDelay:'-0.8s'}}/>
          <div className="absolute bottom-36 right-1/2 w-2 h-2 bg-sky-300/32 rounded-full bubble-float" style={{animationDelay:'-3.8s'}}/>
        </div>

        {/* Animated waves at bottom */}
        <div data-start-wave className="absolute bottom-0 left-0 right-0 h-20 overflow-hidden pointer-events-none">
          <svg viewBox="0 0 2400 80" preserveAspectRatio="none" className="w-[200%] h-full wave-shift" style={{opacity:0.24}}>
            <path d="M0,40 C200,70 400,10 600,40 C800,70 1000,10 1200,40 C1400,70 1600,10 1800,40 C2000,70 2200,10 2400,40 L2400,80 L0,80 Z" fill="#7dd3fc"/>
          </svg>
        </div>
        <div className="absolute bottom-0 left-0 right-0 h-12 overflow-hidden pointer-events-none">
          <svg viewBox="0 0 2400 50" preserveAspectRatio="none" className="w-[200%] h-full wave-shift" style={{opacity:0.18, animationDirection:'reverse', animationDuration:'18s'}}>
            <path d="M0,25 C300,48 600,4 900,25 C1200,48 1500,4 1800,25 C2100,48 2400,4 2700,25 L2700,50 L0,50 Z" fill="#38bdf8"/>
          </svg>
        </div>
      </div>

      {/* Branding: fish (row 1) */}
      <div className="relative px-5 sm:px-10 lg:px-0 pt-10 lg:pt-4 lg-short:pt-0 lg:col-start-1 lg:row-start-1">
        {/* Fish + hook as one group sized by the fish: every hook position is a
            % of the fish box, so it scales and moves with the fish at every
            width. Fish viewBox 160×100, mouth ≈ (144, 52); the hook uses the
            same units (hook box 24×40 = 15 % × 40 % of the fish), its tip
            (3, 26) sits at (160, 52) = 10 % of the fish width in front of the
            mouth, level with it. */}
        <div className="relative w-28 sm:w-40 lg-short:w-24 mb-4 sm:mb-6 lg-short:mb-3 fish-bob">
          <FishLogo className="block w-full h-auto float-fish" />
          <div aria-hidden="true" className="absolute pointer-events-none" style={{ left: '98.125%', top: '26%', width: '15%' }}>
            <div className="relative hook-bob">
              {/* Fishing line: from the hook's eye far up, clipped by the page's
                  overflow-hidden, so it always starts at the top edge */}
              <div
                data-fishing-line
                className="absolute left-1/2 bottom-[88%] w-px h-[300vh] -translate-x-1/2"
                style={{ background: 'linear-gradient(to top, rgba(191,219,254,0.40), rgba(191,219,254,0.14) 50vh)' }}
              />
              <svg className="block w-full h-auto" viewBox="0 116 24 40" fill="none">
                {/* last bit of the line, into the eye */}
                <line x1="12" y1="116" x2="12" y2="120" stroke="rgba(191,219,254,0.40)" strokeWidth="1"/>
                {/* Eye ring */}
                <circle cx="12" cy="123" r="3" stroke="rgba(185,215,255,0.50)" strokeWidth="1.2" fill="none"/>
                {/* Shank */}
                <line x1="12" y1="127" x2="12" y2="139" stroke="rgba(185,215,255,0.82)" strokeWidth="1.9" strokeLinecap="round"/>
                {/* Bend — curves LEFT toward the fish */}
                <path d="M12 139 Q12 153 3 153" stroke="rgba(185,215,255,0.82)" strokeWidth="1.9" fill="none" strokeLinecap="round"/>
                {/* Point — goes back UP on the left; its end (3, 142) is the tip */}
                <line data-hook-tip x1="3" y1="153" x2="3" y2="142" stroke="rgba(185,215,255,0.82)" strokeWidth="1.9" strokeLinecap="round"/>
                {/* Barb */}
                <path d="M3 146 L8 153" stroke="rgba(185,215,255,0.62)" strokeWidth="1.3" strokeLinecap="round"/>
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* Branding: title (row 2, top edge = the card's top edge) */}
      <div className="relative px-5 sm:px-10 lg:px-0 pb-6 lg:pb-0 lg:col-start-1 lg:row-start-2 lg:self-start">
        {/* one line from 1024 px up */}
        <h1 data-start-title className="text-4xl sm:text-5xl xl:text-6xl font-bold mb-4 lg-short:mb-2 leading-tight lg:whitespace-nowrap">Fish Banks<br className="lg:hidden" /><span className="max-lg:hidden"> </span>Game</h1>
        <p className="text-blue-200 text-lg sm:text-xl max-w-md">
          A shared ocean. Competing teams. Will anyone fish sustainably?
        </p>
      </div>

      {/* Feature highlights (below the actions on phones); row 3, bottom edge
          (stats table) = the card's bottom edge */}
      <div className="relative order-last lg:order-none lg:col-start-1 lg:row-start-3 lg:self-end px-5 sm:px-10 lg:px-0 pt-8 pb-12 lg:pt-6 lg-short:pt-4 lg:pb-0">
        <div className="grid grid-cols-2 gap-3 max-w-lg lg:max-w-none">
          {FEATURES.map(({ Icon, title, text }) => (
            <Card key={title} size="sm" className="bg-white/10 ring-white/5 gap-1">
              <CardContent className="flex flex-col gap-1">
                <div className="size-7 rounded-lg bg-cyan-500/20 flex items-center justify-center mb-1 text-cyan-300">
                  <Icon className="size-4" aria-hidden="true" />
                </div>
                <div className="font-bold text-sm">{title}</div>
                <div className="text-muted-foreground text-xs leading-relaxed">{text}</div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Stats — unified strip with internal dividers; the number is the key information */}
        <dl data-start-stats className="grid grid-cols-3 max-w-lg lg:max-w-none mt-3 rounded-xl overflow-hidden border border-white/10 bg-white/[0.04] text-muted-foreground">
          {[
            { value: shipCount(GAME_CONFIG.initialBoote),                                          label: 'Starting fleet' },
            { value: `${GAME_CONFIG.startGuthaben.toLocaleString()}\u00a0€`,                            label: 'Starting balance' },
            { value: `${GAME_CONFIG.startFischbestand.toLocaleString()} / ${GAME_CONFIG.maxFischbestand.toLocaleString()}`, label: 'Fish stock (start/max)' },
            { value: `${GAME_CONFIG.fischPreis}\u00a0€ / fish`,                                         label: 'Fish price' },
            { value: `${GAME_CONFIG.bootKosten}\u00a0€`,                                                label: 'New ship' },
            { value: `${GAME_CONFIG.auctionPreis}\u00a0€`,                                              label: 'Auction price' },
          ].map((s, i) => (
            <div key={i} className={`flex flex-col-reverse px-2 sm:px-3 py-2.5 text-center ${i % 3 < 2 ? 'border-r border-white/10' : ''} ${i < 3 ? 'border-b border-white/10' : ''}`}>
              <dt className="text-[11px] leading-tight mt-1">{s.label}</dt>
              <dd className="font-bold text-white text-sm sm:text-base leading-tight">{s.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* Right panel — action */}
      {/* Desktop: rows 2–3 (title top to stats bottom); Instructor Settings and
          the server status at the bottom (mt-auto), no gap in the middle */}
      <div data-start-box className="relative flex flex-col justify-center lg:justify-start px-5 sm:px-10 lg:px-8 py-8 lg-short:py-6 bg-blue-950/60 border-y lg:border lg:rounded-2xl lg:shadow-2xl border-white/10 lg:col-start-2 lg:row-start-2 lg:row-span-2 lg:self-stretch">
        <div className="w-full max-w-lg lg:max-w-none lg:flex-1 lg:flex lg:flex-col">
        <h2 className="text-2xl font-bold mb-2">Start Game</h2>
        <p className="text-muted-foreground text-sm mb-6 lg-short:mb-4">Host a session or join with a room code.</p>

        <div className="flex flex-col gap-4">
          <Button
            onClick={onCreateGame}
            onPointerEnter={onPrefetchLobby}
            onFocus={onPrefetchLobby}
            className="h-auto w-full justify-between py-5 px-6 rounded-xl text-lg text-left shadow-lg transition-all hover:-translate-y-0.5 hover:bg-teal-800"
          >
            <span>
              <span className="block font-bold">Create Game</span>
              <span className="block text-teal-50 text-sm font-normal">Open a room as host</span>
            </span>
            <ArrowRight className="size-5 text-teal-100" aria-hidden="true" />
          </Button>

          <Button
            variant="secondary"
            onClick={onJoinGame}
            onPointerEnter={onPrefetchLobby}
            onFocus={onPrefetchLobby}
            className="h-auto w-full justify-between py-5 px-6 rounded-xl text-lg text-left shadow-lg ring-1 ring-white/15 transition-all hover:-translate-y-0.5 hover:bg-blue-800"
          >
            <span>
              <span className="block font-bold">Join Game</span>
              <span className="block text-white text-sm font-normal">Enter with 4-letter room code</span>
            </span>
            <ArrowRight className="size-5 text-blue-200" aria-hidden="true" />
          </Button>
        </div>

        <Card size="sm" className="mt-8 lg:mt-6 lg-short:mt-4 bg-white/5 ring-0 text-muted-foreground">
          <CardHeader>
            <CardTitle className="text-label">How it works</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="space-y-1.5 list-decimal list-inside text-xs">
              <li>Host opens a room and shares the 4-letter code</li>
              <li>Players join. Empty slots are taken by AI teams.</li>
              <li>Each round, choose how many ships to send out</li>
              <li>Fish sustainably. Or watch the stock collapse.</li>
            </ol>
          </CardContent>
        </Card>

        <div className="mt-4 lg:mt-auto lg:pt-4 lg-short:pt-2 flex flex-col gap-1">
          <Button
            variant="ghost"
            onClick={onOpenAdmin}
            className="h-11 px-2 -ml-2 self-start text-xs text-muted-foreground hover:text-white"
          >
            <Settings aria-hidden="true" />
            Instructor Settings
          </Button>
          <ConnectionStatus connected={connected} online="Server online" offline="Server offline" />
        </div>
        </div>
      </div>
    </div>
  )
}

export default StartPage
