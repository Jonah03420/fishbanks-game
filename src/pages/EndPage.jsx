import { useEffect } from 'react'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Legend, BarChart, Bar, Cell } from 'recharts'
import { GAME_CONFIG, berechneFischbestand, istKollabiert } from '../game/fishLogic'
import { teamChartColor } from '../game/teamColors'
import { nwKey, rsKey } from '../game/rules'
import { rankOf } from '../game/ranking'
import { IconMedal, IconRobot, IconTrophy } from '../components/icons'
import TeamDot from '../components/TeamDot'
import { shipCount } from '../game/listingFormat'
import { impliedStock } from '../game/stockSignal'
import { legendText, roundFromPayload, TICK_KEEP, niceTicks, axisNumber } from '../components/game/chartTheme'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { finalStockRating, LEVEL_LABEL } from '../game/sustainability'
import { reflection, COMMONS_LABEL } from '../game/reflection'
import { stockTrend, lowestStock } from '../game/keyMoments'
import { agreementOutcome, namesList, ruleText } from '../game/agreement'
import TableScroll from '../components/game/TableScroll'
import NoData from '../components/NoData'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

// Axis labels in a light colour (WCAG AA on the dark panels); the axis line keeps its stroke
const END_TICK = { fontSize: 10, fill: '#dbeafe' }
// Charts: shadcn ChartContainer/ChartTooltip; teams in --chart-1..6, stock in teal
const NW_CONFIG = { 'Net Worth': { label: 'Net Worth' } }
const fishValue = v => `${v.toLocaleString()}\u00a0fish`

// Confetti for the winner (optional celebration): only on the screen of a team
// that finished 1st (shared first places included), only once per game
// (sessionStorage), never with prefers-reduced-motion. canvas-confetti is
// loaded on demand (own chunk). The key is stored when it fires, so React's
// StrictMode double effect in development doesn't swallow it.
function useWinnerConfetti(isWinner, gameKey) {
    useEffect(() => {
        if (!isWinner) return
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
        const key = `fishbanks-confetti:${gameKey}`
        try { if (window.sessionStorage.getItem(key)) return } catch { /* storage blocked: once per mount */ }
        let cancelled = false
        import('canvas-confetti').then(({ default: confetti }) => {
            if (cancelled) return
            try { window.sessionStorage.setItem(key, '1') } catch { /* storage blocked */ }
            confetti({ particleCount: 140, spread: 80, origin: { y: 0.25 }, disableForReducedMotion: true })
        }).catch(() => {})
        return () => { cancelled = true }
    }, [isWinner, gameKey])
}

// The end screen's panels: shadcn Card with the screen's own padding and
// surface (size "flush" sets the card spacing to 0; its data-[size=flush]
// classes win over the Card defaults bg-card / overflow-hidden)
// text: font size and colour of the panel (one class each, prefixed so they
// win over the Card's text-sm / text-card-foreground)
const PANEL_TEXT = 'data-[size=flush]:text-base data-[size=flush]:text-white'
function Panel({ className = '', text = PANEL_TEXT, ...props }) {
    return <Card size="flush" className={`data-[size=flush]:[--card-spacing:0px] data-[size=flush]:overflow-visible ring-white/5 ${text} ${className}`} {...props} />
}

// Reference scenario ("conservative play"): every team sends 1 of its ships to
// the deep sea each round. Scales with the number of teams in the game.
// A conservative benchmark, not an optimum: teams can end with a higher net
// worth than it, so the end screen calls it "Sustainable reference".
function berechneReferenzergebnis(maxRunden, startFischbestand, params, numTeams = 4) {
    let fischbestand = startFischbestand
    const startingCapital = params?.startingCapital ?? GAME_CONFIG.startGuthaben
    let totalGuthaben = startingCapital
    const fishPrice = params?.fishPrice ?? GAME_CONFIG.fischPreis
    const opCost = params?.deepSeaCost ?? GAME_CONFIG.deepSeaCost

    for (let r = 1; r <= maxRunden && fischbestand > 0; r++) {
        // Conservative: each team sends 1 of its 3 ships (~33% capacity)
        const ausgesandtGesamt = numTeams  // 1 ship per team
        const maxFisch = params?.maxFishPopulation ?? GAME_CONFIG.maxFischbestand
        const dichte = fischbestand / maxFisch
        const eff = 25 * Math.sqrt(Math.max(0, dichte))
        const gesamtFang = Math.min(ausgesandtGesamt * eff, fischbestand)
        const perTeamFang = gesamtFang / numTeams
        const gewinn = perTeamFang * fishPrice - 1 * opCost
        totalGuthaben += gewinn
        fischbestand = berechneFischbestand(fischbestand, Math.round(gesamtFang), params)
    }

    return { endFischbestand: fischbestand, endGuthaben: Math.round(totalGuthaben) }
}

// Debriefing for the 'Original (hidden stock)' information mode: the real stock
// per round next to what each team could infer from its own catch per ship
// (src/game/stockSignal.js; the end state is sent in full, see visibility.js).
function HiddenStockDebrief({ verlauf, teams, maxFisch }) {
    const data = verlauf.map(v => {
        const row = { runde: v.runde, real: v.fischbestand }
        teams.forEach(team => {
            const est = impliedStock(v[rsKey(team.slot)], maxFisch)
            row[`est_${team.slot}`] = est == null ? null : Math.round(est)
        })
        return row
    })
    const debriefConfig = {
        real: { label: 'Real stock', color: '#14b8a6' },
        ...Object.fromEntries(teams.map(team => [`est_${team.slot}`, { label: `${team.name} (own catch)`, color: teamChartColor(team.farbe) }])),
    }
    return (
        <Panel className="h-60 data-[size=flush]:bg-white/10 rounded-xl p-4 flex flex-col">
            <h2 className="flex-none font-bold text-sm">This Was the Real Stock</h2>
            <p className="flex-none text-blue-100 text-xs mb-1">Solid: real fish stock. Dashed: what each team could infer from its own catch per ship (unknown weather ±10 %).</p>
            <div className="flex-1 min-h-0">
                <ChartContainer config={debriefConfig} className={`aspect-auto h-full w-full ${TICK_KEEP}`}>
                    <LineChart data={data} margin={{ top: 2, right: 10, left: 0, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                        <XAxis dataKey="runde" stroke="rgba(255,255,255,0.5)" tick={END_TICK} />
                        <YAxis domain={[0, maxFisch]} ticks={niceTicks([], { min: 0, max: maxFisch }).ticks} stroke="rgba(255,255,255,0.5)" tickFormatter={axisNumber} tick={END_TICK} width="auto" />
                        <ChartTooltip content={<ChartTooltipContent labelFormatter={roundFromPayload} valueFormatter={fishValue} />} />
                        <Line type="monotone" dataKey="real" stroke="var(--color-real)" strokeWidth={2.5} name="Real stock" dot={false} />
                        {teams.map(team => (
                            <Line
                                key={team.slot}
                                type="monotone"
                                dataKey={`est_${team.slot}`}
                                stroke={`var(--color-est_${team.slot})`}
                                strokeWidth={1.5}
                                strokeDasharray="4 3"
                                name={`${team.name} (own catch)`}
                                dot={false}
                                connectNulls
                            />
                        ))}
                    </LineChart>
                </ChartContainer>
            </div>
        </Panel>
    )
}

// Learning Reflection: one card per learning objective of the paper (3.1),
// each with one sentence from this game's data (src/game/reflection.js)
const COMMONS_BG = {
    collapsed: 'bg-red-500/20', recovering: 'bg-orange-500/20', sustainable: 'bg-green-500/20',
    atRisk: 'bg-yellow-500/20', unsustainable: 'bg-orange-500/20', critical: 'bg-red-500/20',
}
function ReflectionItem({ n, title, source, status, className = 'bg-white/10', children }) {
    return (
        <div data-reflection={n} className={`${className} rounded-xl p-3`}>
            <div className="flex flex-wrap items-baseline gap-x-2 mb-1">
                <h3 className="font-bold text-sm">{n}. {title}</h3>
                <span className="text-xs text-blue-100">({source})</span>
                {status && <span data-reflection-status className="ml-auto text-xs font-bold text-white">{status}</span>}
            </div>
            <p className="text-xs text-blue-100">{children}</p>
        </div>
    )
}

function EndPage({ gameState, mySlotIndex = null, onRestart }) {
    // 'Original (hidden stock)' game: the stock was hidden until now
    const stockWasHidden = gameState.params?.infoMode === 'hidden'
    // Teams carry their slot index: identity is the slot, never the name
    const teams = gameState.teams.map((t, slot) => ({ ...t, slot }))
    const winner = [...teams].sort((a, b) => b.netWorth - a.netWorth)[0]
    // Collapse = stock below 1 % of capacity (GAME_CONFIG.kollapsSchwelle); the
    // game no longer ends early, so collapse is a status + key moment here.
    const maxFischK = gameState.params?.maxFishPopulation ?? GAME_CONFIG.maxFischbestand
    const kollapsGrenze = Math.round(GAME_CONFIG.kollapsSchwelle * maxFischK)
    // The one rating of the final stock (score card, Final Status, Key
    // Moments, Learning Reflection): src/game/sustainability.js
    const rating = finalStockRating(gameState.fischbestand, maxFischK)
    const kollabiert = rating.collapsed
    // First round after which the stock was below the threshold (verlauf holds the
    // pre-round stock, so the post-round value is the next entry / the final stock)
    const kollapsRunde = (() => {
        const v = gameState.verlauf || []
        for (let i = 0; i < v.length; i++) {
            const nachher = v[i + 1]?.fischbestand ?? gameState.fischbestand
            if (istKollabiert(nachher, maxFischK)) return v[i].runde
        }
        return null
    })()
    const maxRunden = gameState.maxRunden || GAME_CONFIG.maxRunden
    // Host ended the game early (server/round.js endGameEarly): everything below
    // uses only the rounds actually played
    const endedEarly = gameState.endedEarly ?? null
    const playedRounds = endedEarly ? endedEarly.completedRounds : maxRunden
    const noRoundsPlayed = gameState.verlauf.length === 0
    const marketShipPrice = gameState.marketShipPrice || GAME_CONFIG.auctionPreis

    const netWorthDaten = teams.map(team => ({
        name: team.name,
        farbe: team.farbe,
        fill: teamChartColor(team.farbe),
        'Net Worth': team.netWorth,
    }))

    const sortedTeams = [...teams].sort((a, b) => b.netWorth - a.netWorth)
    const ownSlot = mySlotIndex ?? gameState.playerIndex ?? null
    const spielerTeam = teams[ownSlot ?? 0]
    const reflect = reflection(gameState, ownSlot)
    // Fishing agreement: first break, or kept by all parties (null: none applied)
    const agreement = agreementOutcome(gameState)
    // Same rank as in the leaderboard below (ties share a rank)
    const spielerRang = rankOf(spielerTeam, teams)
    // Confetti only on a winning team's own screen (playerIndex = this screen's team)
    useWinnerConfetti(gameState.playerIndex != null && spielerRang === 1,
        `${teams.map(t => `${t.name}=${t.netWorth}`).join(',')}|${gameState.verlauf.length}`)

    const maxFisch = gameState.params?.maxFishPopulation ?? GAME_CONFIG.maxFischbestand
    const numTeams = teams.length
    const sustainabilityScore = rating.score
    // level = score band, or 'collapsed' for the game's collapse (below 1 %)
    const band = rating.level

    const reference = berechneReferenzergebnis(playedRounds, gameState.params?.startingFishStock ?? GAME_CONFIG.startFischbestand, gameState.params, numTeams)

    const maxNW = Math.max(...teams.map(t => t.netWorth), 0)
    // short bar chart: few, nice ticks (0 / 5,000 / 10,000 / 15,000), so none is dropped
    const nwAxis = niceTicks([maxNW], { count: 3 })

    // lowest stock after any round, the final stock included (keyMoments.js)
    const niedrigsterBestand = lowestStock(gameState.verlauf, gameState.fischbestand)
    let groessterEinzelAbfall = { runde: 0, delta: 0 }
    let groessterGewinnVerlust = { team: null, farbe: null, runde: 0, betrag: 0 }
    gameState.verlauf.forEach((v, i) => {
        const fisch = v.fischbestand ?? 0
        if (i > 0) {
            const delta = (gameState.verlauf[i - 1].fischbestand ?? 0) - fisch
            if (delta > groessterEinzelAbfall.delta) {
                groessterEinzelAbfall = { runde: v.runde, delta }
            }
        }
        teams.forEach(team => {
            const rs = v[rsKey(team.slot)]
            if (rs) {
                const netIncome = rs.finalBalance - rs.startBalance
                if (Math.abs(netIncome) > Math.abs(groessterGewinnVerlust.betrag)) {
                    groessterGewinnVerlust = { team: team.name, farbe: team.farbe, runde: v.runde, betrag: netIncome }
                }
            }
        })
    })

    const scoreColor = { sustainable: 'text-green-200', atRisk: 'text-yellow-400', unsustainable: 'text-orange-200', critical: 'text-red-200', collapsed: 'text-red-200' }[band]
    // Panel (Card) surfaces need the data-[size=flush] prefix to beat bg-card
    const scoreBg = { sustainable: 'data-[size=flush]:bg-green-500/15', atRisk: 'data-[size=flush]:bg-yellow-500/15', unsustainable: 'data-[size=flush]:bg-orange-500/15', critical: 'data-[size=flush]:bg-red-500/15', collapsed: 'data-[size=flush]:bg-red-500/15' }[band]
    const scoreBarColor = {
        sustainable: '[&>[data-slot=progress-indicator]]:bg-[#22c55e]', atRisk: '[&>[data-slot=progress-indicator]]:bg-[#f59e0b]',
        unsustainable: '[&>[data-slot=progress-indicator]]:bg-[#f97316]', critical: '[&>[data-slot=progress-indicator]]:bg-[#ef4444]',
        collapsed: '[&>[data-slot=progress-indicator]]:bg-[#ef4444]',
    }[band]

    return (
        // Phones: one column; tablets: two; desktop: three (max 1440 px, centered)
        <div className="w-full min-h-dvh bg-blue-900 text-white p-2 sm:p-4">
        <div className="w-full max-w-[1440px] mx-auto flex flex-col gap-3">

            {/* Top strip: title · winner · score */}
            <div className="flex-none grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">

                {/* Title */}
                <Panel className="data-[size=flush]:flex-row data-[size=flush]:bg-white/10 rounded-xl px-5 py-3 items-center gap-4">
                    <div>
                        <h1 className="text-lg font-bold leading-tight">
                            {kollabiert ? 'Fish Stock Collapsed!' : 'Simulation Complete!'}
                        </h1>
                        <p className="text-blue-100 text-xs mt-0.5">
                            {kollabiert
                                ? 'Tragedy of the Commons'
                                : `${Math.max(0, gameState.fischbestand).toLocaleString()} / ${maxFisch.toLocaleString()}\u00a0fish`}
                        </p>
                        {endedEarly ? (
                            <p className="text-amber-300 text-xs">
                                {endedEarly.completedRounds > 0
                                    ? `Ended early after round ${endedEarly.completedRounds} of ${endedEarly.maxRounds ?? maxRunden}`
                                    : `Ended early before round 1 of ${endedEarly.maxRounds ?? maxRunden} was completed`}
                            </p>
                        ) : (
                            <p className="text-blue-100 text-xs">{gameState.verlauf.length} rounds played</p>
                        )}
                        {stockWasHidden && (
                            <p className="text-amber-300 text-xs mt-0.5">Original mode: the stock was hidden – now revealed</p>
                        )}
                    </div>
                </Panel>

                {/* Winner */}
                <Panel className="data-[size=flush]:flex-row data-[size=flush]:bg-transparent bg-gradient-to-br from-yellow-400/25 to-amber-600/25 border border-yellow-400/60 data-[size=flush]:ring-0 rounded-xl px-5 py-3 items-center gap-4 shadow-lg shadow-yellow-900/40">
                    <div className="w-10 h-10 rounded-full bg-yellow-400/50 border border-yellow-300/60 flex items-center justify-center text-yellow-200 shrink-0">
                        <IconTrophy className="w-5 h-5" />
                    </div>
                    <div>
                        <div className="text-xs text-yellow-100 mb-0.5">Winner</div>
                        <div className="text-xl font-bold flex items-center gap-2"><TeamDot farbe={winner.farbe} />{winner.name}</div>
                        <div className="text-yellow-100 text-sm font-bold">{winner.netWorth.toLocaleString()}&nbsp;€ Net Worth</div>
                        <div className="text-yellow-100 text-xs">{winner.bankBalance.toLocaleString()}&nbsp;€ + {(winner.fleet * marketShipPrice).toLocaleString()}&nbsp;€ ({shipCount(winner.fleet)})</div>
                    </div>
                </Panel>

                {/* Sustainability score */}
                <Panel className={`${scoreBg} rounded-xl px-5 py-3 sm:col-span-2 lg:col-span-1`}>
                    <div className="flex items-center gap-3">
                        <div className={`text-4xl font-bold shrink-0 ${scoreColor}`}>{sustainabilityScore}</div>
                        <div className="flex-1 min-w-0">
                            <div className="text-xs text-blue-100 mb-1">Sustainability Score (0–100)</div>
                            <Progress
                                value={sustainabilityScore}
                                aria-label={`Sustainability score ${sustainabilityScore} of 100`}
                                className={`h-2 mb-1 bg-white/20 ${scoreBarColor} [&>[data-slot=progress-indicator]]:rounded-full [&>[data-slot=progress-indicator]]:duration-1000`}
                            />
                            <div data-score-level={band} className={`text-xs ${scoreColor}`}>
                                {rating.label}
                            </div>
                        </div>
                    </div>
                    {/* Reference comparison: own result next to the sustainable reference */}
                    <div className="grid grid-cols-2 gap-2 mt-2 text-xs text-blue-100" aria-label="Reference comparison" role="group">
                        <Panel text="data-[size=flush]:text-xs data-[size=flush]:text-blue-100" className="data-[size=flush]:bg-white/10 rounded-lg px-2 py-1.5">
                            <div className="text-white font-bold text-xs">Your Result</div>
                            <div>{spielerTeam.netWorth.toLocaleString()}&nbsp;€ Net Worth</div>
                            <div>Rank {spielerRang} / {numTeams}</div>
                        </Panel>
                        <Panel text="data-[size=flush]:text-xs data-[size=flush]:text-blue-100" className="data-[size=flush]:bg-white/10 rounded-lg px-2 py-1.5">
                            <div className="text-white font-bold text-xs" title={`Conservative benchmark, not an optimum: each of the ${numTeams} teams fishes with 1\u00a0ship in the deep sea every round${endedEarly ? ` (${playedRounds} rounds played)` : ''}`}>Sustainable reference (33%)</div>
                            <div>{reference.endFischbestand.toLocaleString()}&nbsp;fish</div>
                            <div>{reference.endGuthaben.toLocaleString()}&nbsp;€</div>
                        </Panel>
                    </div>
                </Panel>
            </div>

            {/* Main 3-column section */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">

                {/* Column 1: Leaderboard + Key Moments */}
                <div className="flex flex-col gap-3 min-h-0">

                    <Panel className="flex-none data-[size=flush]:bg-white/10 rounded-xl p-4">
                        <h2 className="font-bold mb-3 text-sm">Leaderboard</h2>
                        <TableScroll>
                        <Table className="text-sm">
                            <TableHeader>
                                <TableRow className="border-white/10 hover:bg-transparent">
                                    <TableHead className="h-7 px-2 text-xs text-blue-100 w-8">Rank</TableHead>
                                    <TableHead className="h-7 px-2 text-xs text-blue-100">Team</TableHead>
                                    <TableHead className="h-7 px-2 text-xs text-blue-100 text-right">Net Worth</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                            {sortedTeams.map(team => ({ team, rank: rankOf(team, teams) })).map(({ team, rank }) => (
                                <TableRow key={team.slot} className={`border-white/5 hover:bg-white/5 ${team.slot === spielerTeam.slot ? 'bg-white/10' : ''}`}>
                                    <TableCell className="px-2 py-2">
                                        {rank <= 3 ? <IconMedal tier={rank} className="w-4 h-4" /> : <span className="text-xs text-blue-100 w-4 inline-block text-center">{rank}.</span>}
                                    </TableCell>
                                    <TableCell className="px-2 py-2">
                                        <span className="flex items-center gap-1.5">
                                            <TeamDot farbe={team.farbe} />{team.name}
                                            {team.istKI && <span className="text-xs text-blue-100 flex items-center"><IconRobot className="w-3 h-3" /></span>}
                                        </span>
                                    </TableCell>
                                    <TableCell className="px-2 py-2 text-right tabular-nums">
                                        <div className="font-bold text-xs">{team.netWorth.toLocaleString()}&nbsp;€</div>
                                        <div className="text-xs text-blue-100">{team.bankBalance.toLocaleString()}&nbsp;€ + {(team.fleet * marketShipPrice).toLocaleString()}&nbsp;€ ({shipCount(team.fleet)})</div>
                                    </TableCell>
                                </TableRow>
                            ))}
                            </TableBody>
                        </Table>
                        </TableScroll>
                    </Panel>

                    <Panel className="flex-1 data-[size=flush]:bg-white/10 rounded-xl p-4">
                        <h2 className="font-bold mb-3 text-sm">Key Moments</h2>
                        <div className="space-y-2">
                            {niedrigsterBestand && (
                                <div className="flex items-start gap-2 bg-red-500/10 rounded-lg p-2.5">
                                    <div>
                                        <div data-key-moment="lowest" className="font-bold text-xs">Lowest Fish Stock</div>
                                        <div className="text-blue-100 text-xs">After round {niedrigsterBestand.runde}: only {niedrigsterBestand.wert.toLocaleString()}&nbsp;fish</div>
                                    </div>
                                </div>
                            )}
                            {kollapsRunde != null && (
                                <div className="flex items-start gap-2 bg-red-500/20 rounded-lg p-2.5">
                                    <div>
                                        <div className="font-bold text-xs">Fishery Collapsed</div>
                                        <div className="text-blue-100 text-xs">
                                            Round {kollapsRunde}: stock fell below {kollapsGrenze.toLocaleString()}&nbsp;fish (1 % of capacity)
                                            {!kollabiert && ` – recovered to ${Math.max(0, gameState.fischbestand).toLocaleString()} by the end`}
                                        </div>
                                    </div>
                                </div>
                            )}
                            {groessterEinzelAbfall.runde > 0 && (
                                groessterEinzelAbfall.delta > 150 ? (
                                    <div className="flex items-start gap-2 bg-orange-500/10 rounded-lg p-2.5">
                                        <div>
                                            <div className="font-bold text-xs">Largest Single Decline</div>
                                            <div className="text-blue-100 text-xs">Round {groessterEinzelAbfall.runde}: −{groessterEinzelAbfall.delta.toLocaleString()}&nbsp;fish in one round</div>
                                        </div>
                                    </div>
                                ) : (() => {
                                    // "stable" only when the final status is not at risk or worse
                                    const trend = stockTrend(gameState.verlauf, gameState.fischbestand, band)
                                    const span = `over ${trend.rounds} ${trend.rounds === 1 ? 'round' : 'rounds'}`
                                    const text = trend.kind === 'stable' ? 'Stock remained stable – no critical decline recorded'
                                        : trend.kind === 'decline' ? `Steady decline: −${Math.abs(trend.delta).toLocaleString()}\u00a0fish ${span}`
                                        : `${trend.delta > 0 ? `Stock grew by +${trend.delta.toLocaleString()}\u00a0fish` : 'Stock unchanged'} ${span} – still ${LEVEL_LABEL[band].toLowerCase()}`
                                    return (
                                        <div data-key-moment="stock-trend" data-trend={trend.kind} className={`flex items-start gap-2 ${trend.kind === 'stable' ? 'bg-blue-500/10' : 'bg-orange-500/10'} rounded-lg p-2.5`}>
                                            <div>
                                                <div className="text-blue-100 text-xs">{text}</div>
                                            </div>
                                        </div>
                                    )
                                })()
                            )}
                            {groessterGewinnVerlust.team && (
                                <div className={`flex items-start gap-2 ${groessterGewinnVerlust.betrag >= 0 ? 'bg-green-500/10' : 'bg-red-500/10'} rounded-lg p-2.5`}>
                                    <div>
                                        <div className="font-bold text-xs">Biggest Single {groessterGewinnVerlust.betrag >= 0 ? 'Profit' : 'Loss'}</div>
                                        <div className="text-blue-100 text-xs flex items-center gap-1.5 flex-wrap">
                                            <span>Round {groessterGewinnVerlust.runde}:</span>
                                            <TeamDot farbe={groessterGewinnVerlust.farbe} />
                                            <span>{groessterGewinnVerlust.team} {groessterGewinnVerlust.betrag >= 0 ? 'gained' : 'lost'} {Math.abs(groessterGewinnVerlust.betrag).toLocaleString()}&nbsp;€ in one round</span>
                                        </div>
                                    </div>
                                </div>
                            )}
                            {agreement && (
                                <div data-key-moment="agreement" className={`flex items-start gap-2 ${agreement.kept ? 'bg-green-500/10' : 'bg-red-500/10'} rounded-lg p-2.5`}>
                                    <div>
                                        <div className="font-bold text-xs flex items-center gap-1.5 flex-wrap">
                                            {agreement.kept ? 'Agreement kept by all parties' : (
                                                <>
                                                    <span>Agreement broken by</span>
                                                    <TeamDot farbe={teams[agreement.firstBreak.slot]?.farbe} />
                                                    <span>{teams[agreement.firstBreak.slot]?.name} in round {agreement.firstBreak.runde}</span>
                                                </>
                                            )}
                                        </div>
                                        <div className="text-blue-100 text-xs">
                                            {ruleText(agreement.limit)} · {namesList(agreement.parties.map(slot => teams[slot]?.name))}
                                            {agreement.kept
                                                ? ` · ${agreement.roundsApplied} ${agreement.roundsApplied === 1 ? 'round' : 'rounds'}`
                                                : agreement.firstBreak.byAI ? ' · the AI played the team then' : ''}
                                        </div>
                                    </div>
                                </div>
                            )}
                            {gameState.auctionHistory?.length > 0 && (
                                <div className="flex items-start gap-2 bg-yellow-500/10 rounded-lg p-2.5">
                                    <div>
                                        <div className="font-bold text-xs">Auctions this game</div>
                                        <div className="text-blue-100 text-xs">
                                            {(() => {
                                                // preis = price of the whole lot → average per ship = Σ preis / Σ ships
                                                const ships = gameState.auctionHistory.reduce((n, e) => n + (e.ships || 1), 0)
                                                const total = gameState.auctionHistory.reduce((n, e) => n + e.preis, 0)
                                                return `${shipCount(ships)} at avg ${Math.round(total / ships).toLocaleString()}\u00a0€/ship`
                                            })()}
                                        </div>
                                    </div>
                                </div>
                            )}
                            <div className="flex items-start gap-2 bg-blue-500/10 rounded-lg p-2.5">
                                <div data-final-status={band}>
                                    <div className="font-bold text-xs">Final Status</div>
                                    <div className="text-blue-100 text-xs">
                                        {Math.max(0, gameState.fischbestand).toLocaleString()}&nbsp;fish – {kollabiert ? `collapsed (below ${kollapsGrenze}\u00a0fish = 1 % of capacity)` : rating.status}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </Panel>
                </div>

                {/* Column 2: Charts (none if the game ended before the first round was completed) */}
                {noRoundsPlayed ? (
                <div className="flex flex-col gap-3 min-h-0">
                    <Panel className="flex-1 data-[size=flush]:bg-white/10 rounded-xl p-4">
                        <h2 className="font-bold text-sm mb-1">Fish Stock &amp; Net Worth</h2>
                        <NoData>No round was completed, so there is no history to show.</NoData>
                    </Panel>
                </div>
                ) : (
                <div className="flex flex-col gap-3 min-h-0">

                    <Panel className="flex-1 min-h-80 data-[size=flush]:bg-white/10 rounded-xl p-4 flex flex-col">
                        <h2 className="flex-none font-bold text-sm mb-1">Fish Stock &amp; Net Worth</h2>
                        <p className="flex-none text-blue-100 text-xs mb-2">History over all rounds</p>
                        <div className="flex-1 min-h-0">
                            {(() => {
                                const finalFisch = Math.max(0, gameState.fischbestand)
                                const last = gameState.verlauf[gameState.verlauf.length - 1]
                                const historyConfig = {
                                    fischbestand: { label: 'Fish Stock', color: '#14b8a6' },
                                    ...Object.fromEntries(teams.map(team => [nwKey(team.slot), { label: `${team.name} NW`, color: teamChartColor(team.farbe) }])),
                                }
                                const chartData = (last && last.fischbestand !== finalFisch)
                                    ? [...gameState.verlauf, { ...last, runde: last.runde + 1, fischbestand: finalFisch }]
                                    : gameState.verlauf
                                const historyNw = niceTicks(teams.flatMap(team => chartData.map(d => d[nwKey(team.slot)])))
                                return (
                            <ChartContainer config={historyConfig} className={`aspect-auto h-full w-full ${TICK_KEEP}`}>
                                <LineChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                                    <XAxis dataKey="runde" stroke="rgba(255,255,255,0.5)" tick={END_TICK} />
                                    <YAxis yAxisId="left" domain={[0, maxFisch]} ticks={niceTicks([], { min: 0, max: maxFisch }).ticks} stroke="#14b8a6" tickFormatter={axisNumber} tick={END_TICK} width="auto" />
                                    <YAxis yAxisId="right" orientation="right" domain={historyNw.domain} ticks={historyNw.ticks} stroke="rgba(255,255,255,0.3)" tickFormatter={axisNumber} tick={END_TICK} width="auto" />
                                    <ChartTooltip content={<ChartTooltipContent labelFormatter={roundFromPayload} valueFormatter={(value, name) => name === 'Fish Stock' ? fishValue(value) : `${value.toLocaleString()}\u00a0€`} />} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} formatter={legendText} />
                                    <Line yAxisId="left" type="monotone" dataKey="fischbestand" stroke="var(--color-fischbestand)" strokeWidth={2} name="Fish Stock" dot={false} />
                                    {teams.map((team) => (
                                        <Line
                                            key={team.slot}
                                            yAxisId="right"
                                            type="monotone"
                                            dataKey={nwKey(team.slot)}
                                            stroke={`var(--color-${nwKey(team.slot)})`}
                                            strokeWidth={1.5}
                                            strokeDasharray="5 3"
                                            name={`${team.name} NW`}
                                            dot={false}
                                        />
                                    ))}
                                </LineChart>
                            </ChartContainer>
                                )
                            })()}
                        </div>
                    </Panel>

                    {stockWasHidden ? (
                        <HiddenStockDebrief verlauf={gameState.verlauf} teams={teams} maxFisch={maxFisch} />
                    ) : (
                    <Panel className="h-44 data-[size=flush]:bg-white/10 rounded-xl p-4 flex flex-col">
                        <h2 className="flex-none font-bold text-sm mb-1">Net Worth Comparison</h2>
                        <div className="flex-1 min-h-0">
                            <ChartContainer config={NW_CONFIG} className={`aspect-auto h-full w-full ${TICK_KEEP}`}>
                                <BarChart data={netWorthDaten} margin={{ top: 2, right: 10, left: 0, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                                    <XAxis dataKey="name" stroke="rgba(255,255,255,0.5)" tick={END_TICK} />
                                    <YAxis stroke="rgba(255,255,255,0.5)" tickFormatter={axisNumber} tick={END_TICK} width="auto" domain={nwAxis.domain} ticks={nwAxis.ticks} />
                                    <ChartTooltip content={<ChartTooltipContent valueFormatter={v => `${v.toLocaleString()}\u00a0€`} />} />
                                    <Bar dataKey="Net Worth" radius={[3, 3, 0, 0]}>
                                        {netWorthDaten.map((entry, i) => (
                                            <Cell key={i} fill={entry.fill} />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ChartContainer>
                        </div>
                    </Panel>
                    )}
                </div>
                )}

                {/* Column 3: Learning + Restart (full width on tablets) */}
                <div className="flex flex-col gap-3 min-h-0 sm:col-span-2 lg:col-span-1">

                    <Panel className="flex-1 data-[size=flush]:bg-white/10 rounded-xl p-4 flex flex-col">
                        <h2 className="flex-none font-bold text-sm mb-3">Learning Reflection</h2>
                        {!reflect ? (
                            <NoData>No round was completed, so there is nothing to reflect on yet.</NoData>
                        ) : (
                        <div className="flex-1 space-y-2">
                            <ReflectionItem n={1} title="Delays" source="Sterman, 1989">{reflect.delays}</ReflectionItem>
                            <ReflectionItem
                                n={2} title="Tragedy of the commons" source="Hardin, 1968"
                                status={COMMONS_LABEL[reflect.commonsBand]}
                                className={COMMONS_BG[reflect.commonsBand]}
                            >{reflect.commons}</ReflectionItem>
                            <ReflectionItem
                                n={3} title="Cooperation & rules" source="Ostrom, 1999"
                                status={reflect.cooperationStatus}
                                className={reflect.cooperationStatus === 'Agreement kept' ? 'bg-green-500/20' : reflect.cooperationStatus ? 'bg-red-500/20' : undefined}
                            >{reflect.cooperation}</ReflectionItem>
                            {reflect.own && (
                                <ReflectionItem n={4} title="Your own decisions" source="Kolb, 1984">
                                    {reflect.own} What would you change next time?
                                </ReflectionItem>
                            )}
                        </div>
                        )}
                    </Panel>

                    <div className="flex-none">
                        <button
                            onClick={onRestart}
                            className="w-full bg-green-700 hover:bg-green-600 font-bold py-4 rounded-xl text-lg transition-colors"
                        >
                            Play Again
                        </button>
                    </div>
                </div>
            </div>
        </div>
        </div>
    )
}

export default EndPage
