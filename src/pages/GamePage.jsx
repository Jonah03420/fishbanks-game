import { useState, useEffect, lazy, Suspense } from 'react'
import { GAME_CONFIG } from '../game/fishLogic'
import { emergencyPrices } from '../game/rules'
import { useDecisionDraft, agreementCap } from '../hooks/useDecisionDraft'
import { useGameSocket } from '../hooks/useGameSocket'
import AuctionToasts from '../components/game/AuctionToasts'
import RoundSummaryModal from '../components/game/RoundSummaryModal'
import { GameHeader, TabBar } from '../components/game/GameHeader'
import DashboardTab from '../components/game/DashboardTab'
import MarketTab from '../components/game/MarketTab'
import ConfirmDialog from '../components/game/ConfirmDialog'
import ConnectionAlert from '../components/ConnectionAlert'
import HowToPlayDialog from '../components/game/HowToPlayDialog'
import { hasSeenHowToPlay, markHowToPlaySeen } from '../lib/howToPlay'
import { Tabs, TabsContent } from '@/components/ui/tabs'

// Reports tab in its own chunk (it brings @tanstack/react-table); fetched when
// the browser is idle after the game screen opened, so the tab opens at once.
const loadReportsTab = () => import('../components/game/ReportsTab')
const ReportsTab = lazy(loadReportsTab)

// Game screen (thin shell): holds the screen state, derives the display values
// from the server state and wires the tabs together. The sections live in
// src/components/game/, the socket events in src/hooks/useGameSocket.js and
// the decision being prepared in src/hooks/useDecisionDraft.js.
// connected: socket state (useSocket); while false a connection alert is shown
function GamePage({ gameState, setGameState, socket, connected = true, mySlotIndex, roomCode, initialWaitingForServer = false, onLeaveGame, isHost = false, onEndGame }) {
    const [activeTab, setActiveTab] = useState('dashboard')
    useEffect(() => {
        const prefetch = () => { loadReportsTab().catch(() => {}) }
        if ('requestIdleCallback' in window) {
            const id = window.requestIdleCallback(prefetch, { timeout: 3000 })
            return () => window.cancelIdleCallback(id)
        }
        const t = setTimeout(prefetch, 1500)
        return () => clearTimeout(t)
    }, [])
    // "How to play": opens by itself at the first game start of this browser,
    // later only via the "?" button in the header
    const [howToPlayOpen, setHowToPlayOpen] = useState(() => !hasSeenHowToPlay())
    function changeHowToPlay(open) {
        setHowToPlayOpen(open)
        if (!open) markHowToPlaySeen()
    }
    // Open confirmation dialog: null | 'leave' | 'end'
    const [confirmAction, setConfirmAction] = useState(null)
    // Teams are identified by slot index (never by name)
    const [selectedTeamForIncome, setSelectedTeamForIncome] = useState(() => {
        if (mySlotIndex != null && gameState.teams[mySlotIndex]) return mySlotIndex
        const firstHuman = gameState.teams.findIndex(t => !t.istKI)
        return firstHuman >= 0 ? firstHuman : 0
    })
    const [newListingPrice, setNewListingPrice] = useState(
        () => gameState.marketShipPrice || GAME_CONFIG.auctionPreis
    )
    const [newListingCount, setNewListingCount] = useState(1)

    const maxRunden = gameState.maxRunden || GAME_CONFIG.maxRunden
    const marketShipPrice = gameState.marketShipPrice || GAME_CONFIG.auctionPreis
    // 'Original (hidden stock)' mode: the server sends null for hidden values
    // (src/game/visibility.js); the screens then show "hidden", never a number.
    const stockHidden = gameState.fischbestand == null
    const showFishStock = (gameState.params?.showFishStock ?? true) && !stockHidden
    const showOtherCatches = (gameState.params?.showOtherCatches ?? true) && !stockHidden
    const newShipPriceUI = gameState.params?.newShipPrice ?? GAME_CONFIG.bootKosten
    const maxFischUI = gameState.params?.maxFishPopulation ?? GAME_CONFIG.maxFischbestand

    // Active player = my assigned slot
    const activeSlot = mySlotIndex ?? null
    const activeTeam = activeSlot !== null ? gameState.teams[activeSlot] : null

    const isFinalRound = gameState.runde >= maxRunden
    const maxShipOrder = (activeTeam && !isFinalRound) ? Math.ceil(activeTeam.fleet / 2) : 0

    const marketPriceHistory = gameState.verlauf.filter(v => v.marketShipPrice != null)
    const prevMarketPrice = marketPriceHistory.length >= 2
        ? marketPriceHistory[marketPriceHistory.length - 2].marketShipPrice
        : null
    const { buy: emergencyBuyPrice, sell: distressSalePrice } = emergencyPrices(marketShipPrice)

    const draft = useDecisionDraft({ gameState, setGameState, mySlotIndex, maxShipOrder, marketShipPrice, emergencyBuyPrice, distressSalePrice })
    const {
        rundenErgebnis, setRundenErgebnis, prevFischRef,
        waitingForServer, setWaitingForServer, submittedCount, totalPlayers,
    } = useGameSocket({
        socket, mySlotIndex, gameState, setGameState,
        initialFischbestand: gameState.fischbestand,
        initialWaitingForServer,
        pendingAdjustRef: draft.pendingAdjustRef,
    })

    // New ships ordered in this round's submitted decision (the draft is reset
    // on submit): the own team card keeps showing them until the next round
    const [submittedOrder, setSubmittedOrder] = useState(0)

    function handleSubmit() {
        if (activeSlot === null) return
        setSubmittedOrder(draft.safeShipsOrdered)
        socket.emit('submit-decision', {
            roomCode,
            runde: gameState.runde,
            decision: draft.toDecision(),
        })
        draft.resetAfterSubmit()
        setWaitingForServer(true)
    }

    function handleWeiter() {
        if (!rundenErgebnis) return
        const newState = rundenErgebnis.gameStateNachRunde
        const myTeamInNew = mySlotIndex != null ? newState.teams[mySlotIndex] : null
        // Preserve any listings created while this popup was open
        setGameState(prev => ({
            ...newState,
            auctionListings: prev.auctionListings?.length ? prev.auctionListings : (newState.auctionListings || []),
            teams: prev.auctionListings?.length ? prev.teams : newState.teams,
            // ...and sales made meanwhile (the history only grows within a game)
            auctionHistory: (prev.auctionHistory?.length ?? 0) > (newState.auctionHistory?.length ?? 0)
                ? prev.auctionHistory : newState.auctionHistory,
            // ...and agreement changes (agreement-updated) that came in meanwhile
            ...((prev.agreementRev ?? 0) > (newState.agreementRev ?? 0)
                ? { agreements: prev.agreements, agreementRev: prev.agreementRev } : {}),
        }))
        setRundenErgebnis(null)
        setSubmittedOrder(0)
        // the agreements as they will be on screen (a newer agreement-updated wins)
        const agreementState = (gameState.agreementRev ?? 0) > (newState.agreementRev ?? 0) ? gameState : newState
        draft.resetForNewRound(myTeamInNew, agreementCap(agreementState, mySlotIndex))
        prevFischRef.current = newState.fischbestand
    }

    // Fishing agreement requests (server/handlers/agreement.js); the server
    // answers with agreement-updated (all teams) or agreement-error (me)
    const agreementActions = {
        onPropose: limit => socket.emit('propose-agreement', { roomCode, limit }),
        onRespond: (agreementId, accept) => socket.emit('respond-agreement', { roomCode, agreementId, accept }),
        onWithdraw: agreementId => socket.emit('withdraw-agreement', { roomCode, agreementId }),
    }

    // null while the stock is hidden
    const fishDichte = stockHidden ? null : Math.max(0, gameState.fischbestand) / maxFischUI
    const fishPct    = stockHidden ? null : Math.round(fishDichte * 100)

    if (import.meta.env.DEV && activeTab === 'reports') {
        console.log('gameState.verlauf:', gameState.verlauf)
    }

    return (
        // Page scrolls normally; overflow-x-clip (not hidden) keeps the sticky
        // Confirm button on phones working
        <div className="w-full min-h-dvh bg-gradient-to-br from-blue-900 to-blue-950 text-white flex flex-col relative overflow-x-clip">
            <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-cyan-400/[0.07] rounded-full blur-3xl pointer-events-none" />
            <div className="absolute bottom-1/3 right-1/4 w-80 h-80 bg-blue-300/[0.06] rounded-full blur-2xl pointer-events-none" />

            <AuctionToasts />

            {rundenErgebnis && (
                <RoundSummaryModal
                    result={rundenErgebnis}
                    mySlotIndex={mySlotIndex}
                    params={gameState.params}
                    showOtherCatches={showOtherCatches}
                    maxFisch={maxFischUI}
                    newShipPrice={newShipPriceUI}
                    onContinue={handleWeiter}
                />
            )}

            <HowToPlayDialog open={howToPlayOpen} onOpenChange={changeHowToPlay} />

            {confirmAction === 'leave' && (
                <ConfirmDialog
                    message="Leave the game? The AI will take over your team."
                    confirmLabel="Leave game"
                    onConfirm={() => { setConfirmAction(null); onLeaveGame() }}
                    onCancel={() => setConfirmAction(null)}
                />
            )}
            {confirmAction === 'end' && (
                <ConfirmDialog
                    message="End the game for everyone now? The results of the rounds played so far will be shown."
                    confirmLabel="End game"
                    danger
                    onConfirm={() => { setConfirmAction(null); onEndGame() }}
                    onCancel={() => setConfirmAction(null)}
                />
            )}

            {/* Connection lost: stays until the socket is back (then the rejoin
                in App.jsx returns the team, which shows its own notice) */}
            {!connected && (
                <div className="sticky top-0 z-40 px-2 pt-2 w-full max-w-[1440px] mx-auto">
                    <ConnectionAlert kind="lost" title="Connection lost – reconnecting…">
                        The AI plays your team until you are back.
                    </ConnectionAlert>
                </div>
            )}

            <GameHeader
                activeTeam={activeTeam}
                submittedCount={submittedCount}
                totalPlayers={totalPlayers}
                devTools={gameState.devTools}
                onFastForward={() => socket.emit('dev-fast-forward', { roomCode })}
                onLeave={onLeaveGame ? () => setConfirmAction('leave') : undefined}
                onEndGame={isHost && onEndGame ? () => setConfirmAction('end') : undefined}
                onHelp={() => setHowToPlayOpen(true)}
                runde={gameState.runde}
                maxRunden={maxRunden}
            />

            {/* shadcn Tabs: only the active panel is mounted (as before) */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col gap-0">
            <TabBar />

            {/* Tab content (max 1440 px, centered) */}
            <div className="flex-1 w-full max-w-[1440px] mx-auto">
                <TabsContent value="dashboard" className="text-base">
                    <DashboardTab
                        gameState={gameState}
                        activeSlot={activeSlot}
                        activeTeam={activeTeam}
                        marketShipPrice={marketShipPrice}
                        showFishStock={showFishStock}
                        maxFisch={maxFischUI}
                        fishDichte={fishDichte}
                        fishPct={fishPct}
                        draft={draft}
                        fleetSize={draft.fleetSize}
                        isFinalRound={isFinalRound}
                        maxShipOrder={maxShipOrder}
                        newShipPrice={newShipPriceUI}
                        waitingForServer={waitingForServer}
                        submittedCount={submittedCount}
                        totalPlayers={totalPlayers}
                        onSubmit={handleSubmit}
                        ownOrder={waitingForServer ? submittedOrder : draft.safeShipsOrdered}
                        agreementActions={agreementActions}
                    />
                </TabsContent>

                <TabsContent value="reports" className="text-base">
                    <Suspense fallback={<p className="p-3 text-sm text-blue-200">Loading reports…</p>}>
                    <ReportsTab
                        gameState={gameState}
                        activeSlot={activeSlot}
                        roomCode={roomCode}
                        showOtherCatches={showOtherCatches}
                        maxFisch={maxFischUI}
                        selectedTeamForIncome={selectedTeamForIncome}
                        onSelectTeam={setSelectedTeamForIncome}
                    />
                    </Suspense>
                </TabsContent>

                <TabsContent value="market" className="text-base">
                    <MarketTab
                        gameState={gameState}
                        activeSlot={activeSlot}
                        activeTeam={activeTeam}
                        mySlotIndex={mySlotIndex}
                        socket={socket}
                        roomCode={roomCode}
                        marketShipPrice={marketShipPrice}
                        prevMarketPrice={prevMarketPrice}
                        newShipPrice={newShipPriceUI}
                        emergencyBuyPrice={emergencyBuyPrice}
                        distressSalePrice={distressSalePrice}
                        buyCount={draft.buyCount}
                        sellCount={draft.sellCount}
                        draft={draft}
                        listingDraft={{ newListingPrice, setNewListingPrice, newListingCount, setNewListingCount }}
                    />
                </TabsContent>
            </div>
            </Tabs>
        </div>
    )
}

export default GamePage
