import FishGraph from '../components/FishGraph'
import { BarChart, Bar, Cell, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { useState, useEffect, useRef } from 'react'
import { GAME_CONFIG, berechneNetWorth } from '../game/fishLogic'
import { teamHex } from '../game/teamColors'
import { syncServerClock, serverNow } from '../game/serverClock'
import { shipsLabel, lotPrice, lotLabel } from '../game/listingFormat'
import {
    IconAlertTriangle, IconCheck, IconClipboard, IconFish, IconFishingRod,
    IconGavel, IconHourglass, IconNewspaper, IconPlug, IconRobot, IconShip,
    IconTag, IconTrophy,
} from '../components/icons'

// ─── AuctionListingCard ───────────────────────────────────────────────────────

function AuctionListingCard({ listing, mySlotIndex, myBalance, socket, roomCode }) {
    const [timeLeft, setTimeLeft] = useState(null)
    const [bidInput, setBidInput] = useState('')
    const maxBid = Math.max(0, myBalance)

    useEffect(() => {
        if (!listing.timerEndsAt || listing.status !== 'open') { setTimeLeft(null); return }
        // Server-authoritative: end time from the server, corrected by the clock offset
        const update = () => setTimeLeft(Math.max(0, listing.timerEndsAt - serverNow()))
        update()
        const iv = setInterval(update, 100)
        return () => clearInterval(iv)
    }, [listing.timerEndsAt, listing.status])

    const isSeller  = listing.sellerSlot === mySlotIndex
    const isWinning = listing.topBidderSlot === mySlotIndex
    const hasBid    = listing.topBid != null
    const isPassed  = (listing.passedBy || []).includes(mySlotIndex)
    const secLeft   = timeLeft != null ? Math.ceil(timeLeft / 1000) : null
    const minNext   = (listing.topBid != null ? listing.topBid : listing.askingPrice - 1) + 1

    function placeBid() {
        const amount = parseInt(bidInput) || 0
        if (amount < listing.askingPrice || amount <= (listing.topBid ?? 0) || amount > maxBid) return
        socket.emit('place-bid', { roomCode, listingId: listing.id, amount })
        setBidInput('')
    }

    if (listing.status === 'sold') {
        return (
            <div className="bg-green-900/30 border border-green-400/30 rounded-lg p-3">
                <div className="text-xs text-blue-300 mb-1 flex items-center gap-1.5">
                    <TeamDot farbe={listing.sellerFarbe} />{listing.sellerName} — {shipsLabel(listing.ships)}, asking {lotPrice(listing.ships, listing.askingPrice)}
                </div>
                <div className="text-sm font-bold text-green-300 flex items-center gap-1.5">
                    <IconCheck className="w-3.5 h-3.5" /> Sold to {listing.resolution?.buyerName} for {lotPrice(listing.ships, listing.resolution?.price)}
                </div>
            </div>
        )
    }

    if (listing.status === 'returned') {
        return (
            <div className="bg-white/5 border border-white/10 rounded-lg p-3 opacity-60">
                <div className="text-xs text-blue-300 mb-1">
                    {listing.sellerFarbe} {listing.sellerName} — {shipsLabel(listing.ships)}, asking {lotPrice(listing.ships, listing.askingPrice)}
                </div>
                <div className="text-sm text-blue-400">↩️ No bids — ship returned to seller</div>
            </div>
        )
    }

    return (
        <div className={`border rounded-lg p-3 ${isWinning ? 'border-green-400/40 bg-green-900/20' : 'border-white/15 bg-white/5'}`}>
            <div className="flex items-start justify-between mb-1.5">
                <div>
                    <div className="text-xs font-bold text-white">
                        {listing.sellerFarbe} {listing.sellerName} — {listing.ships} ship{listing.ships !== 1 ? 's' : ''}
                    </div>
                    <div className="text-xs text-blue-300">asking {lotPrice(listing.ships, listing.askingPrice)}</div>
                </div>
                <div className="shrink-0 ml-2">
                    {isSeller && !hasBid && (
                        <button
                            onClick={() => socket.emit('cancel-listing', { roomCode, listingId: listing.id })}
                            className="text-xs bg-red-500/20 hover:bg-red-500/40 border border-red-400/30 px-2 py-0.5 rounded transition-colors text-red-300"
                        >
                            Cancel
                        </button>
                    )}
                    {isSeller && hasBid && <span className="text-xs text-blue-400 bg-white/10 px-2 py-0.5 rounded">Your listing</span>}
                    {!isSeller && isWinning && <span className="text-xs text-green-300 bg-green-900/40 px-2 py-0.5 rounded flex items-center gap-1"><IconTrophy className="w-3 h-3" />Winning</span>}
                    {!isSeller && hasBid && !isWinning && <span className="text-xs text-red-300 bg-red-900/30 px-2 py-0.5 rounded flex items-center gap-1"><IconAlertTriangle className="w-3 h-3" />Outbid</span>}
                    {!isSeller && !hasBid && !isPassed && <span className="text-xs text-blue-500">No bids yet</span>}
                    {!isSeller && isPassed && !hasBid && <span className="text-xs text-blue-500">Passed</span>}
                </div>
            </div>

            {hasBid && (
                <div className="text-xs text-blue-200 mb-2">
                    Top bid: <span className="font-bold text-white">{lotPrice(listing.ships, listing.topBid)}</span>
                    {' '}by <span className="text-blue-300">{listing.topBidderName}</span>
                </div>
            )}

            {secLeft != null && (
                <div className="mb-2">
                    <div className="flex justify-between text-xs mb-0.5">
                        <span className="text-blue-400">Timer</span>
                        <span className={secLeft <= 3 ? 'text-red-400 font-bold' : secLeft <= 6 ? 'text-yellow-400' : 'text-green-400'}>{secLeft}s</span>
                    </div>
                    <div className="w-full bg-white/10 rounded-full h-1.5 overflow-hidden">
                        <div
                            className={`h-1.5 rounded-full transition-none ${secLeft <= 6 ? 'bg-red-400' : secLeft <= 12 ? 'bg-yellow-400' : 'bg-green-400'}`}
                            style={{ width: `${Math.min(100, (timeLeft / (listing.timerDurationMs || 20000)) * 100)}%` }}
                        />
                    </div>
                </div>
            )}

            {!isSeller && !isPassed && (
                <div className="flex gap-2 items-center mt-1">
                    <input
                        type="number"
                        min={minNext}
                        max={maxBid}
                        step={10}
                        value={bidInput}
                        onChange={e => setBidInput(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && placeBid()}
                        placeholder={`≥ ${minNext.toLocaleString()}€${listing.ships > 1 ? ' total' : ''}`}
                        className={`flex-1 bg-white/10 border rounded px-2 py-1 text-xs min-w-0 ${
                            (parseInt(bidInput) || 0) > maxBid ? 'border-red-400/50 text-red-300' : 'border-white/20 text-white'
                        }`}
                    />
                    <button
                        onClick={placeBid}
                        disabled={(parseInt(bidInput) || 0) > maxBid}
                        className="bg-blue-500/30 hover:bg-blue-500/50 disabled:opacity-40 disabled:cursor-not-allowed border border-blue-400/30 text-xs font-medium px-3 py-1 rounded transition-colors whitespace-nowrap"
                    >
                        Bid
                    </button>
                    {/* The top bidder can't pass (server rejects it too) */}
                    {!isWinning && (
                        <button
                            onClick={() => socket.emit('pass-listing', { roomCode, listingId: listing.id })}
                            className="bg-white/10 hover:bg-white/20 border border-white/10 text-xs text-blue-400 px-3 py-1 rounded transition-colors"
                        >
                            Pass
                        </button>
                    )}
                </div>
            )}
            {!isSeller && isPassed && (
                <div className="text-xs text-blue-500 mt-1">You passed on this listing</div>
            )}
        </div>
    )
}

// ─── Team color helpers ───────────────────────────────────────────────────────

function TeamDot({ farbe }) {
    return <span className="inline-block w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: teamHex(farbe) }} />
}

// ─── Zone SVG icons ───────────────────────────────────────────────────────────

function IconHarbor() {
    return (
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <circle cx="8" cy="3.5" r="1.5" />
            <line x1="8" y1="5" x2="8" y2="13" />
            <path d="M5 10l3 3 3-3" />
            <path d="M5 8h6" />
        </svg>
    )
}
function IconCoastal() {
    return (
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <path d="M1 6c1.5-2 3-2 4.5 0s3 2 4.5 0 3-2 4.5 0" />
            <path d="M1 10c1.5-2 3-2 4.5 0s3 2 4.5 0 3-2 4.5 0" />
        </svg>
    )
}
function IconDeepSea() {
    return (
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <path d="M8 2v10" />
            <path d="M5 9l3 3 3-3" />
            <path d="M3 5h2M11 5h2" />
            <circle cx="8" cy="2" r="1" fill="currentColor" stroke="none" />
        </svg>
    )
}

// ─── Toast notification icons ─────────────────────────────────────────────────

// ─── Component ────────────────────────────────────────────────────────────────

function GamePage({ gameState, setGameState, socket, mySlotIndex, roomCode, initialWaitingForServer = false }) {
    const [currentHarbor, setCurrentHarbor] = useState(0)
    const [currentCoastal, setCurrentCoastal] = useState(0)
    const [currentDeepSea, setCurrentDeepSea] = useState(() => {
        const firstHuman = gameState.teams.find(t => !t.istKI)
        return firstHuman ? firstHuman.fleet : 0
    })
    const [currentShipsOrdered, setCurrentShipsOrdered] = useState(0)
    const [rundenErgebnis, setRundenErgebnis] = useState(null)
    const [activeTab, setActiveTab] = useState('dashboard')
    const [buyConfirm, setBuyConfirm] = useState(false)
    // true after a rejoin when this round's decision was already submitted
    const [waitingForServer, setWaitingForServer] = useState(initialWaitingForServer)
    const [submittedCount, setSubmittedCount] = useState(0)
    const [totalPlayers, setTotalPlayers] = useState(0)
    const [pendingBuys, setPendingBuys] = useState(0)
    const [pendingSells, setPendingSells] = useState(0)
    const prevFischRef = useRef(gameState.fischbestand)
    const [selectedTeamForIncome, setSelectedTeamForIncome] = useState(() => {
        if (mySlotIndex != null && gameState.teams[mySlotIndex]) return gameState.teams[mySlotIndex].name
        return gameState.teams.find(t => !t.istKI)?.name ?? gameState.teams[0]?.name ?? ''
    })
    const [newListingPrice, setNewListingPrice] = useState(
        () => gameState.marketShipPrice || GAME_CONFIG.auctionPreis
    )
    const [newListingCount, setNewListingCount] = useState(1)
    const [auctionToasts, setAuctionToasts] = useState([])
    function dismissToast(id) {
        setAuctionToasts(t => t.map(x => x.id === id ? { ...x, exiting: true } : x))
        setTimeout(() => setAuctionToasts(t => t.filter(x => x.id !== id)), 200)
    }
    const prevListingsRef = useRef([])
    const myTeamNameRef = useRef(null)
    // Always-current snapshot of this round's not-yet-submitted emergency buy/sell —
    // re-applied on top of server team data so 'listings-updated' broadcasts (which
    // carry the server's pre-decision balances) don't wipe the optimistic preview.
    const pendingAdjustRef = useRef({ slotIndex: null, buys: 0, sells: 0, buyPrice: 0, sellPrice: 0, marketShipPrice: 0 })

    // The client only renders server state and sends decisions (server.js,
    // processRound). There is no local round calculation any more.
    // Always-current ref for my team name — avoids stale closure in socket handlers.
    myTeamNameRef.current = (mySlotIndex != null && gameState.teams?.[mySlotIndex]?.name) || null

    // Ref always holds latest allocation values — avoids stale closure in useEffect below.
    const allocRef = useRef({ h: 0, c: 0, d: 0 })

    const maxRunden = gameState.maxRunden || GAME_CONFIG.maxRunden
    const marketShipPrice = gameState.marketShipPrice || GAME_CONFIG.auctionPreis
    const showFishStock = gameState.params?.showFishStock ?? true
    const showOtherCatches = gameState.params?.showOtherCatches ?? true
    const newShipPriceUI = gameState.params?.newShipPrice ?? GAME_CONFIG.bootKosten
    const maxFischUI = gameState.params?.maxFishPopulation ?? GAME_CONFIG.maxFischbestand

    // Active player = my assigned slot
    const activeSlot = mySlotIndex ?? null
    const activeTeam = activeSlot !== null ? gameState.teams[activeSlot] : null

    const fleetSize = activeTeam ? activeTeam.fleet : 0
    const totalAllocated = currentHarbor + currentCoastal + currentDeepSea
    const allAllocated = totalAllocated === fleetSize
    const isFinalRound = gameState.runde >= maxRunden
    const maxShipOrder = (activeTeam && !isFinalRound) ? Math.ceil(activeTeam.fleet / 2) : 0
    const safeShipsOrdered = Math.min(currentShipsOrdered, maxShipOrder)

    const marketPriceHistory = gameState.verlauf.filter(v => v.marketShipPrice != null)
    const prevMarketPrice = marketPriceHistory.length >= 2
        ? marketPriceHistory[marketPriceHistory.length - 2].marketShipPrice
        : null
    const emergencyBuyPrice  = Math.round(marketShipPrice * 1.5 / 10) * 10
    const distressSalePrice  = Math.round(marketShipPrice * 0.5 / 10) * 10
    pendingAdjustRef.current = {
        slotIndex: mySlotIndex, buys: pendingBuys, sells: pendingSells,
        buyPrice: emergencyBuyPrice, sellPrice: distressSalePrice, marketShipPrice,
    }
    const buyCount  = activeTeam?.instantBuyCount  || 0
    const sellCount = activeTeam?.instantSellCount || 0

    function handleBootKaufen() {
        if (activeSlot === null || buyCount >= 2) return
        const neueBoote = activeTeam.fleet + 1
        setGameState({
            ...gameState,
            teams: gameState.teams.map((team, i) => {
                if (i !== activeSlot) return team
                const newBankBalance = team.bankBalance - emergencyBuyPrice
                return { ...team, fleet: neueBoote, bankBalance: newBankBalance, instantBuyCount: buyCount + 1, auctionPurchases: (team.auctionPurchases || 0) + 1, netWorth: berechneNetWorth(newBankBalance, neueBoote, marketShipPrice) }
            })
        })
        // Auto-allocate the new ship to deep sea so allAllocated stays true
        setCurrentDeepSea(prev => prev + 1)
        setPendingBuys(prev => prev + 1)
        setBuyConfirm(true)
        setTimeout(() => setBuyConfirm(false), 2000)
    }

    function handleBootVerkaufen() {
        if (activeSlot === null || activeTeam.fleet <= 1 || sellCount >= 2) return
        const neueBoote = activeTeam.fleet - 1
        let h = currentHarbor, c = currentCoastal, d = currentDeepSea
        if (h + c + d > neueBoote) {
            if (d > 0) d--
            else if (c > 0) c--
            else h--
        }
        setCurrentHarbor(h)
        setCurrentCoastal(c)
        setCurrentDeepSea(d)
        setGameState({
            ...gameState,
            teams: gameState.teams.map((team, i) => {
                if (i !== activeSlot) return team
                const newBankBalance = team.bankBalance + distressSalePrice
                return { ...team, fleet: neueBoote, bankBalance: newBankBalance, instantSellCount: sellCount + 1, netWorth: berechneNetWorth(newBankBalance, neueBoote, marketShipPrice) }
            })
        })
        setPendingSells(prev => prev + 1)
    }

    function handleSubmit() {
        if (activeSlot === null) return
        socket.emit('submit-decision', {
            roomCode,
            runde: gameState.runde,
            decision: {
                harborShips: currentHarbor,
                coastalShips: currentCoastal,
                deepSeaShips: currentDeepSea,
                shipsToBuy: pendingBuys,
                shipsToSell: pendingSells,
                newShipOrders: safeShipsOrdered,
            }
        })
        setPendingBuys(0)
        setPendingSells(0)
        setWaitingForServer(true)
        setCurrentHarbor(0)
        setCurrentCoastal(0)
        setCurrentDeepSea(0)
        setCurrentShipsOrdered(0)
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
        }))
        setRundenErgebnis(null)
        setCurrentHarbor(0)
        setCurrentCoastal(0)
        setCurrentDeepSea(myTeamInNew ? myTeamInNew.fleet : 0)
        setCurrentShipsOrdered(0)
        setPendingBuys(0)
        setPendingSells(0)
        prevFischRef.current = newState.fischbestand
    }

    function handleListShip() {
        if (!activeTeam || newListingCount < 1 || activeTeam.fleet - newListingCount < 1 || !newListingPrice) return
        socket.emit('create-listing', {
            roomCode,
            ships: newListingCount,
            askingPrice: Math.max(1, newListingPrice),
        })
        setNewListingCount(1)
    }

    // Keep allocRef current every render so the fleet-trim effect reads fresh values.
    allocRef.current = { h: currentHarbor, c: currentCoastal, d: currentDeepSea }

    // When fleet shrinks (ship listed/sold via auction), trim zone allocations so they
    // never exceed fleet size — prevents the "Allocate X ships first" deadlock.
    useEffect(() => {
        if (mySlotIndex === null) return
        const team = gameState.teams[mySlotIndex]
        if (!team) return
        const { h, c, d } = allocRef.current
        const excess = (h + c + d) - team.fleet
        if (excess <= 0) return
        let nh = h, nc = c, nd = d
        for (let i = 0; i < excess; i++) {
            if (nd > 0) nd--
            else if (nc > 0) nc--
            else if (nh > 0) nh--
        }
        setCurrentHarbor(nh)
        setCurrentCoastal(nc)
        setCurrentDeepSea(nd)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [gameState.teams[mySlotIndex ?? 0]?.fleet, mySlotIndex])

    // Multiplayer socket events
    useEffect(() => {
        if (!socket) return

        function onDecisionReceived({ submitted, total }) {
            setSubmittedCount(submitted)
            setTotalPlayers(total)
        }

        function onRoundComplete({ gameState: newGS }) {
            if (import.meta.env.DEV) console.log('[round-complete] verlauf:', JSON.stringify(newGS.verlauf))
            if (mySlotIndex != null) newGS.playerIndex = mySlotIndex
            const lastV = newGS.verlauf[newGS.verlauf.length - 1]
            const alterFisch = lastV?.fischbestand ?? prevFischRef.current
            setRundenErgebnis({
                runde: lastV?.runde ?? (newGS.runde - 1),
                teams: newGS.teams,
                alterFischbestand: alterFisch,
                fischDelta: newGS.fischbestand - alterFisch,
                neuerFischbestand: newGS.fischbestand,
                wetterfaktor: newGS.letzterWetterfaktor ?? lastV?.wetterfaktor,
                gesamtFang: newGS.letzterGesamtFang ?? lastV?.gesamtFang ?? 0,
                auctionEvents: newGS.letzteAuktionEvents || [],
                listingEvents: newGS.letzteListingEvents || [],
                roundDeliveries: newGS.roundDeliveries || [],
                aiShipPurchases: newGS.aiShipPurchases || [],
                newPendingOffers: newGS.pendingAuctionOffers || [],
                gameStateNachRunde: newGS,
            })
            prevFischRef.current = newGS.fischbestand
            setWaitingForServer(false)
            setSubmittedCount(0)
        }

        function onGameEnded({ gameState: newGS }) {
            if (mySlotIndex != null) newGS.playerIndex = mySlotIndex
            const lastV = newGS.verlauf[newGS.verlauf.length - 1]
            const alterFisch = lastV?.fischbestand ?? prevFischRef.current
            setRundenErgebnis({
                runde: lastV?.runde ?? newGS.runde,
                teams: newGS.teams,
                alterFischbestand: alterFisch,
                fischDelta: newGS.fischbestand - alterFisch,
                neuerFischbestand: newGS.fischbestand,
                wetterfaktor: newGS.letzterWetterfaktor ?? lastV?.wetterfaktor,
                gesamtFang: newGS.letzterGesamtFang ?? lastV?.gesamtFang ?? 0,
                auctionEvents: newGS.letzteAuktionEvents || [],
                listingEvents: newGS.letzteListingEvents || [],
                roundDeliveries: newGS.roundDeliveries || [],
                aiShipPurchases: newGS.aiShipPurchases || [],
                newPendingOffers: newGS.pendingAuctionOffers || [],
                gameStateNachRunde: newGS,
            })
            setWaitingForServer(false)
        }

        function onRoundError({ message }) {
            setWaitingForServer(false)
            alert(`Round error: ${message}`)
        }

        function onListingsUpdated({ listings, teams, serverNow: sNow }) {
            syncServerClock(sNow)
            // Toast notifications — wrapped in try-catch so any error here never
            // blocks the state update below.
            try {
                const prev = prevListingsRef.current
                const myTeamName = myTeamNameRef.current
                const toasts = []

                for (const listing of listings) {
                    const old = prev.find(l => l.id === listing.id)
                    if (!old) {
                        const isMine = listing.sellerName === myTeamName
                        if (!isMine) {
                            toasts.push({ id: `${listing.id}-new`, type: 'new', msg: `${listing.sellerName} listed ${lotLabel(listing.ships, listing.askingPrice)}` })
                        }
                    } else {
                        const topBidChanged = listing.topBid != null && listing.topBid !== (old.topBid ?? null)
                        if (topBidChanged) {
                            const bidderName = listing.topBidderName
                            const isSeller = listing.sellerName === myTeamName
                            const wasTopBidder = old.topBidderName != null && old.topBidderName === myTeamName
                            const isNewTopBidder = bidderName === myTeamName
                            console.log('[toast-bid]', { myTeamName, bidderName, isSeller, wasTopBidder, isNewTopBidder, topBid: listing.topBid, oldTopBid: old.topBid })
                            if (isSeller) {
                                toasts.push({ id: `${listing.id}-bid-${listing.topBid}`, type: 'bid', msg: `${bidderName} bid ${Number(listing.topBid).toLocaleString()}€ on your listing` })
                            } else if (wasTopBidder && !isNewTopBidder) {
                                toasts.push({ id: `${listing.id}-outbid-${listing.topBid}`, type: 'outbid', msg: `You were outbid by ${bidderName} (${Number(listing.topBid).toLocaleString()}€)` })
                            } else if (!isNewTopBidder) {
                                toasts.push({ id: `${listing.id}-bid-${listing.topBid}`, type: 'bid', msg: `${bidderName} bid ${Number(listing.topBid).toLocaleString()}€ on ${listing.sellerName}'s listing` })
                            }
                        }
                    }
                }

                if (toasts.length > 0) {
                    setAuctionToasts(t => [...t, ...toasts])
                    toasts.forEach(toast => {
                        setTimeout(() => dismissToast(toast.id), 5000)
                    })
                }
            } catch (e) {
                console.warn('Auction toast error (non-fatal):', e)
            } finally {
                prevListingsRef.current = listings
            }

            const adj = pendingAdjustRef.current
            const mergedTeams = (adj.slotIndex != null && (adj.buys > 0 || adj.sells > 0))
                ? teams.map((t, i) => {
                    if (i !== adj.slotIndex) return t
                    const bankBalance = t.bankBalance - adj.buys * adj.buyPrice + adj.sells * adj.sellPrice
                    const fleet = t.fleet + adj.buys - adj.sells
                    return { ...t, bankBalance, fleet, netWorth: berechneNetWorth(bankBalance, fleet, adj.marketShipPrice) }
                })
                : teams
            setGameState(prev => ({ ...prev, auctionListings: listings, teams: mergedTeams }))
        }

        socket.on('decision-received', onDecisionReceived)
        socket.on('round-complete', onRoundComplete)
        socket.on('game-ended', onGameEnded)
        socket.on('listings-updated', onListingsUpdated)
        socket.on('round-error', onRoundError)

        return () => {
            socket.off('decision-received', onDecisionReceived)
            socket.off('round-complete', onRoundComplete)
            socket.off('game-ended', onGameEnded)
            socket.off('listings-updated', onListingsUpdated)
            socket.off('round-error', onRoundError)
        }
    }, [socket, mySlotIndex])

    // ── Tab helpers ──────────────────────────────────────────────────────────────

    const tabs = [
        { id: 'dashboard', label: 'Dashboard' },
        { id: 'reports',   label: 'Reports' },
        { id: 'market',    label: 'Market' },
    ]

    const fishDichte = Math.max(0, gameState.fischbestand) / maxFischUI
    const fishPct    = Math.round(fishDichte * 100)

    if (import.meta.env.DEV && activeTab === 'reports') {
        console.log('gameState.verlauf:', gameState.verlauf)
    }

    return (
        <div className="w-full h-full bg-gradient-to-br from-blue-800 to-blue-950 text-white flex flex-col relative overflow-hidden">
            <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-cyan-400/[0.07] rounded-full blur-3xl pointer-events-none" />
            <div className="absolute bottom-1/3 right-1/4 w-80 h-80 bg-blue-300/[0.06] rounded-full blur-2xl pointer-events-none" />

            {/* Auction notification toasts */}
            {auctionToasts.length > 0 && (
                <div className="fixed top-4 right-4 z-[60] flex flex-col gap-2 items-end pointer-events-none">
                    {auctionToasts.map(toast => {
                        const ToastIcon = toast.type === 'outbid' ? IconAlertTriangle : toast.type === 'bid' ? IconGavel : IconTag
                        return (
                            <div
                                key={toast.id}
                                className={`relative overflow-hidden flex items-center gap-2 pl-3 pr-2 py-2 rounded-xl shadow-xl border text-sm font-medium max-w-xs pointer-events-auto
                                    ${toast.exiting ? 'animate-fade-out' : 'animate-fade-in'}
                                    ${toast.type === 'outbid'
                                        ? 'bg-red-900/90 border-red-500/50 text-red-100'
                                        : toast.type === 'bid'
                                        ? 'bg-blue-800/90 border-blue-400/50 text-blue-100'
                                        : 'bg-green-900/90 border-green-500/50 text-green-100'
                                    }`}
                            >
                                <ToastIcon />
                                <span className="flex-1">{toast.msg}</span>
                                <button
                                    onClick={() => dismissToast(toast.id)}
                                    aria-label="Dismiss notification"
                                    className="shrink-0 text-current/50 hover:text-current transition-colors px-1 leading-none text-base"
                                >
                                    ×
                                </button>
                                {!toast.exiting && (
                                    <div className="absolute bottom-0 left-0 h-0.5 bg-current/40 toast-progress-bar" />
                                )}
                            </div>
                        )
                    })}
                </div>
            )}

            {/* Round result modal */}
            {rundenErgebnis && (
                <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
                    <div className="bg-blue-900 border border-blue-700 rounded-xl p-5 max-w-3xl w-full shadow-2xl max-h-[90vh] overflow-y-auto">
                        <h2 className="text-xl font-bold mb-0.5 text-center">Round {rundenErgebnis.runde} Complete</h2>
                        <p className="text-blue-400 text-xs text-center mb-3">End of year {rundenErgebnis.runde}</p>

                        {/* At-a-glance summary strip */}
                        {(() => {
                            const totalDelivered = rundenErgebnis.roundDeliveries.reduce((s, d) => s + d.count, 0)
                            const tradedShips = (rundenErgebnis.auctionEvents || []).filter(e => e.erfolg).length
                                + (rundenErgebnis.listingEvents || []).reduce((s, e) => s + (e.erfolg ? e.ships : 0), 0)
                            const stats = [
                                { Icon: IconFishingRod, label: 'Total catch', value: `${(rundenErgebnis.gesamtFang || 0).toLocaleString()} fish` },
                                { Icon: IconFish, label: 'Fish stock', value: Math.max(0, rundenErgebnis.neuerFischbestand).toLocaleString(), delta: rundenErgebnis.fischDelta },
                                { Icon: IconShip, label: 'Ships delivered', value: totalDelivered > 0 ? `+${totalDelivered}` : '—' },
                                { Icon: IconGavel, label: 'Ships traded', value: tradedShips > 0 ? tradedShips : '—' },
                            ]
                            return (
                                <div className="grid grid-cols-4 gap-2 mb-4">
                                    {stats.map((s, i) => (
                                        <div key={i} className="bg-white/10 rounded-lg p-2 text-center">
                                            <div className="w-7 h-7 mx-auto rounded-lg bg-cyan-500/20 flex items-center justify-center mb-1 text-cyan-300"><s.Icon className="w-4 h-4" /></div>
                                            <div className="text-[11px] text-blue-300">{s.label}</div>
                                            <div className="text-sm font-bold text-white">
                                                {s.value}
                                                {s.delta != null && s.delta !== 0 && (
                                                    <span className={`ml-1 text-xs font-bold ${s.delta >= 0 ? 'text-green-300' : 'text-red-300'}`}>
                                                        {s.delta >= 0 ? '+' : ''}{s.delta.toLocaleString()}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )
                        })()}

                        <div className="flex gap-3">
                        {/* YOUR RESULTS */}
                        <div className="flex-1 min-w-0">
                            <div className="text-xs font-bold text-blue-400 uppercase tracking-wider mb-2 flex items-center gap-1.5"><IconFishingRod className="w-3.5 h-3.5" />Your Results</div>
                            {(showOtherCatches ? rundenErgebnis.teams : rundenErgebnis.teams.filter(t => !t.istKI)).map(team => {
                                const s = team.roundSummary
                                if (!s) return null
                                const fishP = gameState.params?.fishPrice ?? GAME_CONFIG.fischPreis
                                const intRate = gameState.params?.interestRate ?? GAME_CONFIG.zinsRate
                                return (
                                    <div key={team.name} className="bg-white/10 rounded-lg p-3 mb-2 last:mb-0">
                                        <div className="flex items-center gap-2 mb-2">
                                            <span className="font-bold text-sm flex items-center gap-1.5"><TeamDot farbe={team.farbe} />{team.name}</span>
                                            {team.istKI && <span className="text-xs text-blue-400 flex items-center gap-1"><IconRobot className="w-3 h-3" />AI</span>}
                                            {s.deliveredShips > 0 ? (
                                                <span className="text-xs text-green-400 ml-auto">+{s.deliveredShips} new ship{s.deliveredShips !== 1 ? 's' : ''} delivered, ready next round</span>
                                            ) : team.shipsInDelivery > 0 && (
                                                <span className="text-xs text-green-400 ml-auto">+{team.shipsInDelivery} ship{team.shipsInDelivery !== 1 ? 's' : ''} arriving next round</span>
                                            )}
                                        </div>
                                        <div className="space-y-0.5 text-xs">
                                            <div className="flex justify-between text-blue-200">
                                                <span>Balance at start of round</span>
                                                <span className="text-white">{s.startBalance.toLocaleString()}€</span>
                                            </div>
                                            {(s.auctionSaleIncome || 0) > 0 && (
                                                <div className="flex justify-between text-blue-200">
                                                    <span>Auction sale income</span>
                                                    <span className="text-green-300">+{s.auctionSaleIncome.toLocaleString()}€</span>
                                                </div>
                                            )}
                                            {(s.auctionBuyCost || 0) > 0 && (
                                                <div className="flex justify-between text-blue-200">
                                                    <span>Auction purchase cost</span>
                                                    <span className="text-red-300">−{s.auctionBuyCost.toLocaleString()}€</span>
                                                </div>
                                            )}
                                            {(s.quickSellIncome || 0) > 0 && (
                                                <div className="flex justify-between text-blue-200">
                                                    <span>Quick sell (distress, ½ price)</span>
                                                    <span className="text-green-300">+{s.quickSellIncome.toLocaleString()}€</span>
                                                </div>
                                            )}
                                            {(s.quickBuyCost || 0) > 0 && (
                                                <div className="flex justify-between text-blue-200">
                                                    <span>Quick buy (emergency, 1.5× price)</span>
                                                    <span className="text-red-300">−{s.quickBuyCost.toLocaleString()}€</span>
                                                </div>
                                            )}
                                            <div className="flex justify-between text-blue-200">
                                                <span>Operating costs ({s.harborShips}H / {s.coastalShips}C / {s.deepSeaShips}D ships)</span>
                                                <span className="text-red-300">−{s.opCosts.toLocaleString()}€</span>
                                            </div>
                                            {s.requestedAllocation && (
                                                <div className="text-[11px] text-amber-300 pl-2">
                                                    Allocation corrected to your fleet of {s.deployedShips} ship{s.deployedShips !== 1 ? 's' : ''} (submitted {s.requestedAllocation.harbor}H / {s.requestedAllocation.coastal}C / {s.requestedAllocation.deep}D; unassigned ships stay in the harbor)
                                                </div>
                                            )}
                                            <div className="flex justify-between text-blue-200">
                                                <span>Fish caught: {s.fang} fish × {fishP}€/fish{s.catchFactor != null && s.catchFactor < 1 ? ` (limited by fish stock: ${Math.round(s.catchFactor * 100)}% of normal catch)` : ''}</span>
                                                <span className="text-green-300">+{s.fishRevenue.toLocaleString()}€</span>
                                            </div>
                                            <div className="flex justify-between text-blue-200">
                                                <span>Interest ({s.minBalance >= 0 ? `+${(intRate * 100).toFixed(0)}%` : '−5%'} on {s.minBalance.toLocaleString()}€ min balance)</span>
                                                <span className={s.zinsen >= 0 ? 'text-green-300' : 'text-red-300'}>{s.zinsen >= 0 ? '+' : ''}{s.zinsen.toLocaleString()}€</span>
                                            </div>
                                            {s.actualOrder > 0 && (
                                                <div className="flex justify-between text-blue-200">
                                                    <span>Ship orders ({s.actualOrder} × {(s.newShipPrice ?? newShipPriceUI).toLocaleString()}€)</span>
                                                    <span className="text-red-300">−{s.orderCost.toLocaleString()}€</span>
                                                </div>
                                            )}
                                            <div className="flex justify-between font-bold text-sm pt-1.5 border-t border-white/15 mt-1">
                                                <span>Final balance</span>
                                                <span>{s.finalBalance.toLocaleString()}€</span>
                                            </div>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>

                        {/* Right column — fishery update & market activity */}
                        <div className="w-[38%] flex-none flex flex-col gap-3 self-stretch">

                        {/* FISHERY UPDATE */}
                        {(() => {
                            const naturalGrowth = rundenErgebnis.neuerFischbestand - rundenErgebnis.alterFischbestand + (rundenErgebnis.gesamtFang || 0)
                            return (
                                <div className="shrink-0">
                                    <div className="text-xs font-bold text-blue-400 uppercase tracking-wider mb-2 flex items-center gap-1.5"><IconFish className="w-3.5 h-3.5" />Fishery Update</div>
                                    <div className={`rounded-lg p-3 ${rundenErgebnis.fischDelta < 0 ? 'bg-red-500/20 border border-red-400/30' : 'bg-green-500/15 border border-green-400/20'}`}>
                                        <div className="grid grid-cols-2 gap-x-3 text-xs leading-relaxed mb-2">
                                            <div className="text-blue-200">Total catch: <span className="text-white font-bold">{(rundenErgebnis.gesamtFang || 0).toLocaleString()} fish</span></div>
                                            <div className="text-blue-200">Weather factor: <span className="text-white font-bold">{rundenErgebnis.wetterfaktor != null ? rundenErgebnis.wetterfaktor.toFixed(2) : '—'}×</span></div>
                                            <div className="text-blue-200">Natural growth: <span className={naturalGrowth >= 0 ? 'text-green-300' : 'text-red-300'}>{naturalGrowth >= 0 ? '+' : ''}{naturalGrowth.toLocaleString()} fish</span></div>
                                            <div className="text-blue-200">Net stock change: <span className={rundenErgebnis.fischDelta >= 0 ? 'text-green-300' : 'text-red-300'}>{rundenErgebnis.fischDelta >= 0 ? '+' : ''}{rundenErgebnis.fischDelta.toLocaleString()} fish</span></div>
                                        </div>
                                        <div className={`font-bold text-sm text-center ${rundenErgebnis.fischDelta < 0 ? 'text-red-200' : 'text-green-200'}`}>
                                            Fish stock: {Math.max(0, rundenErgebnis.alterFischbestand).toLocaleString()} → {Math.max(0, rundenErgebnis.neuerFischbestand).toLocaleString()}
                                        </div>
                                    </div>
                                </div>
                            )
                        })()}

                        {/* Merged Market Activity feed — deliveries, AI purchases, pending offers, auction & listing results */}
                        {(() => {
                            const items = []
                            rundenErgebnis.roundDeliveries.forEach((d, i) => items.push({
                                key: `del-${i}`, Icon: IconShip, color: 'text-green-200', farbe: d.farbe,
                                text: `${d.name}: +${d.count} ship${d.count !== 1 ? 's' : ''} delivered`
                            }))
                            ;(rundenErgebnis.aiShipPurchases || []).forEach((p, i) => items.push({
                                key: `aip-${i}`, Icon: IconRobot, color: 'text-blue-200', farbe: p.farbe,
                                text: `${p.name} purchased ${p.count} ship${p.count !== 1 ? 's' : ''} at auction (${p.price.toLocaleString()}€ each)`
                            }))
                            ;(rundenErgebnis.newPendingOffers || []).forEach((o, i) => items.push({
                                key: `pend-${i}`, Icon: IconHourglass, color: 'text-yellow-200', farbe: o.sellerFarbe,
                                text: `${o.sellerName} offered ${o.count} ship${o.count !== 1 ? 's' : ''} at auction — bid in the Market tab next round`
                            }))
                            rundenErgebnis.auctionEvents.forEach((ev, i) => items.push({
                                key: `auc-${i}`, Icon: IconGavel, color: ev.erfolg ? 'text-yellow-200' : 'text-blue-400',
                                text: ev.erfolg
                                    ? `1 ship sold to ${ev.kaeufer} for ${ev.preis.toLocaleString()}€`
                                    : 'No bid received – ship not sold'
                            }))
                            ;(rundenErgebnis.listingEvents || []).forEach((ev, i) => items.push({
                                key: `list-${i}`, Icon: IconClipboard, color: ev.erfolg ? 'text-indigo-200' : 'text-blue-400',
                                text: ev.erfolg
                                    ? `${shipsLabel(ev.ships)} from ${ev.sellerName} sold to ${ev.kaeufer} for ${lotPrice(ev.ships, ev.preis)}`
                                    : `${ev.ships} ship${ev.ships !== 1 ? 's' : ''} from ${ev.sellerName} – no qualifying bid, returned to seller`
                            }))

                            return (
                                <div className="bg-white/5 border border-white/10 rounded-lg p-2.5 flex-1 flex flex-col min-h-[8rem]">
                                    <div className="text-xs font-bold text-blue-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"><IconNewspaper className="w-3.5 h-3.5" />Market Activity</div>
                                    {items.length === 0 ? (
                                        <div className="flex-1 flex items-center justify-center text-xs text-blue-400 italic text-center px-4">
                                            No deliveries, trades or auction activity this round.
                                        </div>
                                    ) : (
                                        <div className="space-y-1.5 overflow-y-auto pr-1">
                                            {items.map(item => (
                                                <div key={item.key} className={`text-xs flex items-start gap-1.5 ${item.color}`}>
                                                    <item.Icon className="w-3.5 h-3.5 mt-0.5" />
                                                    {item.farbe && <span className="mt-0.5"><TeamDot farbe={item.farbe} /></span>}
                                                    <span>{item.text}</span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )
                        })()}

                        {rundenErgebnis.neuerFischbestand < maxFischUI * 0.40 && (
                            <div className="bg-orange-500/20 border border-orange-400/40 rounded-lg p-2.5 text-xs text-orange-200 text-center">
                                <strong>Warning:</strong> Fish stock is below 40% — sustainable yields are at risk!
                            </div>
                        )}
                        </div>
                        </div>

                        <button
                            onClick={handleWeiter}
                            className="w-full bg-green-500 hover:bg-green-400 font-bold py-3 rounded-xl transition-colors text-base mt-4"
                        >
                            {/* The game always runs to the last round (no early end on collapse) */}
                            {rundenErgebnis.gameStateNachRunde?.phase === 'ende'
                                ? 'View Final Results →'
                                : `Continue to Round ${rundenErgebnis.runde + 1} →`
                            }
                        </button>
                    </div>
                </div>
            )}

            {/* Header */}
            <div className="flex-none relative flex justify-between items-center px-4 py-2 border-b border-white/10">
                <div className="flex items-center gap-2">
                    <h1 className="text-base font-bold">Fish Banks Game</h1>
                    {activeTeam && (
                        <span className="flex items-center gap-1.5 text-xs px-2 py-0.5 rounded font-medium bg-blue-500/30 text-blue-200">
                            <TeamDot farbe={activeTeam.farbe} />
                            {activeTeam.name} (You)
                        </span>
                    )}
                </div>
                {totalPlayers > 1 && (
                    <div className="absolute left-1/2 -translate-x-1/2 flex items-center gap-1.5">
                        <span className="text-xs text-blue-300">Submitted:</span>
                        <span className="text-sm font-bold text-white">{submittedCount} / {totalPlayers}</span>
                    </div>
                )}
                {/* Dev tools: only when the server runs with DEV_TOOLS=1 (never in production) */}
                {gameState.devTools && (
                    <button
                        onClick={() => socket.emit('dev-fast-forward', { roomCode })}
                        title="AI plays all remaining rounds for every team (host only, DEV_TOOLS=1)"
                        className="ml-auto mr-4 text-xs bg-gray-800 hover:bg-gray-700 border border-white/10 text-gray-300 px-3 py-1 rounded-full"
                    >
                        DEV: fast-forward
                    </button>
                )}
                <div className="text-right">
                    <div className="text-xs text-blue-200 leading-none">Round</div>
                    <div className="text-xl font-bold leading-tight">{gameState.runde} / {maxRunden}</div>
                </div>
            </div>

            {/* Tab bar */}
            <div className="flex-none flex border-b border-white/10 bg-blue-950/40">
                {tabs.map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`px-5 py-2 text-sm font-medium transition-colors border-b-2 ${
                            activeTab === tab.id
                                ? 'border-cyan-400 text-white'
                                : 'border-transparent text-blue-400 hover:text-blue-200'
                        }`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* Tab content */}
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">

                {/* ── Tab 1: Dashboard ──────────────────────────────────────────── */}
                {activeTab === 'dashboard' && (
                    <div className="p-3 flex flex-col gap-2 h-full">

                        {/* Team cards — single row, rich data */}
                        <div className="flex-none flex gap-2">
                            {gameState.teams.map((team, index) => {
                                const isActive = index === activeSlot
                                const fleetVal = team.fleet * marketShipPrice
                                const rs = team.roundSummary
                                const lastNetIncome = rs ? rs.fishRevenue - rs.opCosts : null
                                return (
                                    <div
                                        key={team.name}
                                        className={`flex-1 rounded-xl px-3 py-2.5 overflow-hidden transition-all border-l-4 ${
                                            isActive ? 'bg-white/15' : 'bg-white/8'
                                        }`}
                                        style={{
                                            borderLeftColor: teamHex(team.farbe),
                                            boxShadow: isActive ? `0 0 20px ${teamHex(team.farbe)}33, inset 0 0 0 1px ${teamHex(team.farbe)}22` : 'none'
                                        }}
                                    >
                                        <div className="flex justify-between items-center mb-0.5">
                                            <div className="flex items-center gap-1.5 min-w-0">
                                                <TeamDot farbe={team.farbe} />
                                                <span className="font-bold text-sm truncate">{team.name}</span>
                                            </div>
                                            <span className="text-xs opacity-70 shrink-0 ml-1 inline-flex items-center">
                                                {team.istKI ? (
                                                    team.disconnectedHuman
                                                        ? <IconPlug className="w-3 h-3 text-orange-400" />
                                                        : <IconRobot className="w-3 h-3" />
                                                ) : isActive ? (
                                                    <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                                                ) : (
                                                    <span className="w-1.5 h-1.5 rounded-full bg-white/40" />
                                                )}
                                            </span>
                                        </div>
                                        {team.istKI && (
                                            <div className="text-xs mb-1">
                                                {team.disconnectedHuman
                                                    ? <span className="text-orange-400">Disconnected · AI playing</span>
                                                    : <span className="text-blue-500">{team.aiDifficulty === 'hard' ? 'Hard AI' : 'Easy AI'}</span>
                                                }
                                            </div>
                                        )}
                                        <div className="text-xs space-y-0.5 mb-1">
                                            <div className="flex justify-between">
                                                <span className="text-blue-300">Balance</span>
                                                <span className="text-white">{team.bankBalance.toLocaleString()}€</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-blue-300">Fleet</span>
                                                <span className="text-yellow-300">{team.fleet} × {marketShipPrice.toLocaleString()}€ = {fleetVal.toLocaleString()}€</span>
                                            </div>
                                            <div className="border-t border-white/20" />
                                            <div className="flex justify-between font-bold">
                                                <span className="text-blue-200">Net Worth</span>
                                                <span className="text-white text-sm">{team.netWorth.toLocaleString()}€</span>
                                            </div>
                                        </div>
                                        {(team.shipsInDelivery || 0) > 0 && (
                                            <div className="text-xs text-green-400 mb-0.5">+{team.shipsInDelivery} arriving next round</div>
                                        )}
                                        {rs && (
                                            <div className="text-xs border-t border-white/10 pt-0.5 mt-0.5 text-blue-400">
                                                Rnd {gameState.runde - 1}: {rs.fang} fish ·{' '}
                                                <span className={lastNetIncome >= 0 ? 'text-green-400' : 'text-red-400'}>
                                                    {lastNetIncome >= 0 ? '+' : ''}{lastNetIncome.toLocaleString()}€
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                )
                            })}
                        </div>

                        {/* Fish stock bar */}
                        <div className={`flex-none bg-white/10 border border-white/5 rounded-xl px-3 py-2 ${fishDichte <= 0.30 ? 'pulse-critical' : ''}`}>
                            <div className="flex justify-between items-center mb-1">
                                <span className="font-bold text-sm">Fish Stock</span>
                                {showFishStock
                                    ? <span className="font-bold text-sm">{Math.max(0, gameState.fischbestand).toLocaleString()} / {maxFischUI.toLocaleString()}</span>
                                    : <span className="font-bold text-sm text-blue-400">Hidden by instructor</span>
                                }
                            </div>
                            <div className="w-full rounded-full h-3 overflow-hidden mb-1 relative" style={{ background: 'rgba(255,255,255,0.12)' }}>
                                {showFishStock && (
                                    <div className="absolute inset-0 rounded-full" style={{ background: 'linear-gradient(to right, #ef4444, #f59e0b 40%, #22c55e 80%)' }} />
                                )}
                                <div
                                    className="absolute top-0 right-0 h-full fish-bar-transition rounded-r-full"
                                    style={{
                                        width: showFishStock ? `${100 - fishPct}%` : '0%',
                                        background: 'rgba(10,20,40,0.8)'
                                    }}
                                />
                                {!showFishStock && (
                                    <div className="absolute inset-0 rounded-full fish-bar-transition" style={{ background: '#3b82f6' }} />
                                )}
                            </div>
                            <div className={`text-xs ${showFishStock ? (fishDichte > 0.60 ? 'text-green-300' : fishDichte > 0.30 ? 'text-yellow-300' : 'text-red-300') : 'text-blue-400'}`}>
                                {showFishStock ? (fishDichte > 0.60 ? 'Healthy' : fishDichte > 0.30 ? 'Endangered' : 'Critical!') : 'Observe catch rates to estimate stock'}
                            </div>
                        </div>

                        {/* Decision panel */}
                        {waitingForServer ? (
                            <div className="flex-1 min-h-0 bg-white/10 rounded-xl p-3 flex flex-col items-center justify-center gap-3">
                                <p className="text-blue-200 text-sm font-medium">Decision submitted!</p>
                                {totalPlayers > 1 && (
                                    <p className="text-blue-400 text-xs">Waiting for other players… {submittedCount} / {totalPlayers}</p>
                                )}
                                <div className="w-32 h-1.5 bg-white/20 rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-cyan-400 rounded-full transition-all duration-300"
                                        style={{ width: `${totalPlayers > 0 ? (submittedCount / totalPlayers) * 100 : 50}%` }}
                                    />
                                </div>
                            </div>
                        ) : activeTeam ? (
                            <div className="flex-1 min-h-0 bg-white/10 border border-white/5 rounded-xl p-3 flex flex-col gap-2 overflow-y-auto">

                                <h2 className="font-bold text-sm">{activeTeam.name} – Ship Allocation</h2>

                                {(activeTeam.shipsInDelivery || 0) > 0 && (
                                    <div className="bg-green-500/15 border border-green-400/30 rounded-lg px-2.5 py-1 text-xs text-green-200">
                                        {activeTeam.shipsInDelivery} ship{activeTeam.shipsInDelivery !== 1 ? 's' : ''} arriving this round from last round's order
                                    </div>
                                )}

                                {/* Zone allocator */}
                                <div className="bg-white/5 rounded-lg p-2.5">
                                    <div className="flex justify-between items-center mb-1.5">
                                        <span className="text-xs font-bold text-blue-200">Deploy {fleetSize} ships:</span>
                                        <span className={`text-xs font-bold ${allAllocated ? 'text-green-300' : 'text-yellow-300'}`}>
                                            {totalAllocated} / {fleetSize}
                                        </span>
                                    </div>
                                    {[
                                        { label: 'Harbor',   icon: <IconHarbor />,   hint: '50€/ship · no catch',    val: currentHarbor,  set: setCurrentHarbor },
                                        { label: 'Coastal',  icon: <IconCoastal />,  hint: '150€/ship · max 15/ship', val: currentCoastal, set: setCurrentCoastal },
                                        { label: 'Deep Sea', icon: <IconDeepSea />,  hint: '250€/ship · max 25/ship', val: currentDeepSea, set: setCurrentDeepSea },
                                    ].map(({ label, icon, hint, val, set }) => (
                                        <div key={label} className="flex items-center gap-1.5 mb-1 last:mb-0">
                                            <div className="flex items-center gap-1 w-[72px] text-blue-300">
                                                {icon}
                                                <span className="text-xs">{label}</span>
                                            </div>
                                            <button onClick={() => set(Math.max(0, val - 1))} disabled={val === 0}
                                                aria-label={`Fewer ships to ${label}`}
                                                className="bg-white/20 hover:bg-white/30 disabled:opacity-30 w-6 h-6 rounded-full font-bold text-sm flex items-center justify-center shrink-0">−</button>
                                            <span className="w-5 text-center font-bold text-sm">{val}</span>
                                            <button onClick={() => set(val + 1)} disabled={totalAllocated >= fleetSize}
                                                aria-label={`More ships to ${label}`}
                                                className="bg-white/20 hover:bg-white/30 disabled:opacity-30 w-6 h-6 rounded-full font-bold text-sm flex items-center justify-center shrink-0">+</button>
                                            <span className="text-xs text-blue-300 opacity-70">{hint}</span>
                                        </div>
                                    ))}
                                </div>

                                {/* Zone Statistics table */}
                                {(() => {
                                    const sqrtD     = Math.sqrt(Math.max(0, fishDichte))
                                    const fishPrice = gameState.params?.fishPrice   ?? GAME_CONFIG.fischPreis
                                    const hCost     = gameState.params?.harborCost  ?? GAME_CONFIG.harborCost
                                    const cCost     = gameState.params?.coastalCost ?? GAME_CONFIG.coastalCost
                                    const dCost     = gameState.params?.deepSeaCost ?? GAME_CONFIG.deepSeaCost
                                    const cCatch    = 15 * sqrtD
                                    const dCatch    = 25 * sqrtD
                                    const cRev      = cCatch * fishPrice
                                    const dRev      = dCatch * fishPrice
                                    const hProfit   = -hCost
                                    const cProfit   = cRev - cCost
                                    const dProfit   = dRev - dCost
                                    const pCls      = v => v >= 0 ? 'text-green-300' : 'text-red-300'
                                    const fmt       = v => v.toFixed(1)
                                    const rows = [
                                        { label: 'Catch/Ship',   h: '0',             c: fmt(cCatch),      d: fmt(dCatch) },
                                        { label: 'Fish Price',   h: `${fishPrice}€`, c: `${fishPrice}€`,  d: `${fishPrice}€` },
                                        { label: 'Revenue/Ship', h: '0€',            c: `${fmt(cRev)}€`,  d: `${fmt(dRev)}€` },
                                        { label: 'Op Cost/Ship', h: `${hCost}€`,     c: `${cCost}€`,      d: `${dCost}€` },
                                    ]
                                    return (
                                        <div className="bg-white/5 rounded-lg p-2.5">
                                            <div className="text-xs font-bold text-blue-200 mb-1">Zone Statistics (current fish density)</div>
                                            <div className="grid grid-cols-4 gap-x-2 text-xs mb-0.5">
                                                <div />
                                                <div className="font-medium text-blue-200 text-center">Harbor</div>
                                                <div className="font-medium text-blue-200 text-center">Coastal</div>
                                                <div className="font-medium text-blue-200 text-center">Deep Sea</div>
                                            </div>
                                            {rows.map(row => (
                                                <div key={row.label} className="grid grid-cols-4 gap-x-2 text-xs leading-5 border-t border-white/5">
                                                    <div className="text-blue-400">{row.label}</div>
                                                    <div className="text-center text-blue-100">{row.h}</div>
                                                    <div className="text-center text-blue-100">{row.c}</div>
                                                    <div className="text-center text-blue-100">{row.d}</div>
                                                </div>
                                            ))}
                                            <div className="grid grid-cols-4 gap-x-2 text-xs leading-5 border-t border-white/10 mt-0.5 pt-0.5 font-bold">
                                                <div className="text-blue-400">Profit/Ship</div>
                                                <div className={`text-center ${pCls(hProfit)}`}>−{hCost}€</div>
                                                <div className={`text-center ${pCls(cProfit)}`}>{cProfit >= 0 ? '+' : ''}{fmt(cProfit)}€</div>
                                                <div className={`text-center ${pCls(dProfit)}`}>{dProfit >= 0 ? '+' : ''}{fmt(dProfit)}€</div>
                                            </div>
                                            <div className="text-xs text-blue-500 mt-1">Based on current fish density: {fishPct}%</div>
                                        </div>
                                    )
                                })()}

                                {/* Expected This Round */}
                                {(() => {
                                    const sqrtD = Math.sqrt(Math.max(0, fishDichte))
                                    const fishP = gameState.params?.fishPrice ?? GAME_CONFIG.fischPreis
                                    const hCst = gameState.params?.harborCost ?? GAME_CONFIG.harborCost
                                    const cCst = gameState.params?.coastalCost ?? GAME_CONFIG.coastalCost
                                    const dCst = gameState.params?.deepSeaCost ?? GAME_CONFIG.deepSeaCost
                                    const expCatch = Math.round((currentCoastal * 15 + currentDeepSea * 25) * sqrtD)
                                    const expRev = expCatch * fishP
                                    const expOp = currentHarbor * hCst + currentCoastal * cCst + currentDeepSea * dCst
                                    const expNet = expRev - expOp
                                    return (
                                        <div className="bg-white/5 rounded-lg p-2.5">
                                            <div className="text-xs font-bold text-blue-200 mb-1.5">Expected This Round</div>
                                            <div className="grid grid-cols-3 gap-x-3 text-xs leading-relaxed mb-2">
                                                <div className="text-blue-300">Catch: <span className="text-white font-bold">~{expCatch}</span></div>
                                                <div className="text-blue-300">Revenue: <span className="text-green-300">+{expRev.toLocaleString()}€</span></div>
                                                <div className="text-blue-300">Op costs: <span className="text-red-300">−{expOp.toLocaleString()}€</span></div>
                                            </div>
                                            <div className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 ${expNet >= 0 ? 'bg-green-500/15 border border-green-400/20' : 'bg-red-500/15 border border-red-400/20'}`}>
                                                <span className="text-xs font-bold text-blue-200">Net income</span>
                                                <span className={`font-bold text-base ${expNet >= 0 ? 'text-green-300' : 'text-red-300'}`}>
                                                    {expNet >= 0 ? '+' : ''}{expNet.toLocaleString()}€
                                                </span>
                                            </div>
                                        </div>
                                    )
                                })()}

                                {/* Order New Ships */}
                                <div className="flex gap-2 items-start">
                                    <div className={`flex-1 rounded-lg px-2.5 py-1.5 ${isFinalRound ? 'bg-white/5 border border-white/10 opacity-60' : 'bg-cyan-500/10 border border-cyan-400/15'}`}>
                                        <div className="text-xs font-bold text-blue-200 mb-1">
                                            Order New Ships
                                            {isFinalRound
                                                ? <span className="font-normal text-yellow-400"> · disabled in final round — ships ordered now would never arrive</span>
                                                : <span className="font-normal text-blue-400"> · {newShipPriceUI.toLocaleString()}€ · next round · max {maxShipOrder}</span>
                                            }
                                        </div>
                                        {isFinalRound ? (
                                            <div className="text-xs text-blue-500 italic">Ship orders pay immediately but deliver next round, which doesn't exist after the final round.</div>
                                        ) : (
                                            <div className="flex items-center gap-1 flex-wrap">
                                                {Array.from({ length: maxShipOrder + 1 }, (_, i) => {
                                                    const overBudget = i > 0 && activeTeam && i * newShipPriceUI > activeTeam.bankBalance
                                                    return (
                                                        <button
                                                            key={i}
                                                            onClick={() => setCurrentShipsOrdered(i)}
                                                            title={overBudget ? 'Will result in negative balance' : undefined}
                                                            className={`min-w-[1.75rem] h-7 rounded px-1 font-bold text-sm transition-colors ${
                                                                safeShipsOrdered === i
                                                                    ? 'bg-cyan-500 text-white'
                                                                    : overBudget
                                                                    ? 'bg-white/10 text-orange-400 hover:bg-white/20'
                                                                    : 'bg-white/20 hover:bg-white/30 text-white'
                                                            }`}
                                                        >{i}</button>
                                                    )
                                                })}
                                                {safeShipsOrdered > 0 && (
                                                    <span className={`text-xs ml-0.5 ${safeShipsOrdered * newShipPriceUI > (activeTeam?.bankBalance ?? 0) ? 'text-orange-400' : 'text-blue-300'}`}>−{(safeShipsOrdered * newShipPriceUI).toLocaleString()}€</span>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>

                            </div>
                        ) : (
                            <div className="flex-1 min-h-0 bg-white/10 rounded-xl p-3 flex items-center justify-center">
                                <p className="text-blue-300 text-center text-xs">All decisions submitted.<br />Processing round…</p>
                            </div>
                        )}

                        {!waitingForServer && activeTeam && (
                            <button
                                onClick={handleSubmit}
                                disabled={!allAllocated}
                                className="flex-none w-full bg-green-500 hover:bg-green-400 disabled:opacity-50 disabled:cursor-not-allowed font-bold py-2.5 rounded-xl text-sm transition-colors"
                            >
                                {allAllocated ? `Confirm Round ${gameState.runde}` : `Allocate all ${fleetSize} ships first`}
                            </button>
                        )}
                    </div>
                )}

                {/* ── Tab 2: Reports ────────────────────────────────────────────── */}
                {activeTab === 'reports' && (
                    <div className="p-3 flex gap-3">

                        {/* Left column: Annual Report */}
                        <div className="flex-1 flex flex-col gap-3 min-w-0">
                            <h3 className="text-xs font-medium text-blue-400 uppercase tracking-wide mb-1">Annual Report</h3>
                                {(showOtherCatches ? gameState.teams : gameState.teams.filter(t => !t.istKI)).map(team => {
                                    const rows = []

                                    // Round 0 starting state — derive from first verlauf _rs if available
                                    const firstRs = gameState.verlauf[0]?.[`${team.name}_rs`]
                                    const startBal = firstRs?.startBalance ?? GAME_CONFIG.startGuthaben
                                    rows.push({ runde: 0, isStart: true, balance: startBal })

                                    // Historical rounds
                                    for (let i = 0; i < gameState.verlauf.length; i++) {
                                        const v = gameState.verlauf[i]
                                        const rs = v[`${team.name}_rs`]
                                        if (rs) {
                                            rows.push({ runde: v.runde, isStart: false, ...rs })
                                        } else if (i === gameState.verlauf.length - 1 && team.roundSummary) {
                                            rows.push({ runde: v.runde, isStart: false, ...team.roundSummary })
                                        }
                                    }

                                    const dataRows = rows.filter(r => !r.isStart)
                                    const totCatch = dataRows.reduce((s, r) => s + (r.fang || 0), 0)
                                    const totRev   = dataRows.reduce((s, r) => s + (r.fishRevenue || 0), 0)
                                    const totMarket = dataRows.reduce((s, r) => s + (r.auctionSaleIncome || 0) - (r.auctionBuyCost || 0) + (r.quickSellIncome || 0) - (r.quickBuyCost || 0), 0)
                                    const totOp    = dataRows.reduce((s, r) => s + (r.opCosts || 0), 0)
                                    const totInt   = dataRows.reduce((s, r) => s + (r.zinsen || 0), 0)
                                    const totOrd   = dataRows.reduce((s, r) => s + (r.orderCost || 0), 0)

                                    return (
                                        <div key={team.name} className="bg-white/10 border border-white/5 rounded-xl p-3 border-l-4"
                                            style={{ borderLeftColor: teamHex(team.farbe) }}>
                                            <div className="flex items-center gap-2 mb-2">
                                                <TeamDot farbe={team.farbe} />
                                                <span className="font-bold text-sm">{team.name}</span>
                                                {team.istKI && (
                                                    <span className="text-xs text-blue-300 bg-blue-500/15 px-1.5 py-0.5 rounded">
                                                        AI · {team.aiDifficulty === 'hard' ? 'Hard' : 'Easy'}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="overflow-x-auto">
                                                <table className="w-full text-xs border-collapse">
                                                    <thead>
                                                        <tr className="text-blue-400 border-b border-white/10">
                                                            <th className="text-left py-1 pr-2 font-medium">Rnd</th>
                                                            <th className="text-right py-1 px-1 font-medium">Catch</th>
                                                            <th className="text-right py-1 px-1 font-medium">Revenue</th>
                                                            <th className="text-right py-1 px-1 font-medium">Market ±€</th>
                                                            <th className="text-right py-1 px-1 font-medium">Op Cost</th>
                                                            <th className="text-right py-1 px-1 font-medium">Interest</th>
                                                            <th className="text-right py-1 px-1 font-medium">Orders</th>
                                                            <th className="text-right py-1 pl-1 font-medium">Balance</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {rows.map((r, i) => (
                                                            <tr key={i} className={`border-b border-white/5 ${i % 2 !== 0 ? 'bg-white/5' : ''}`}>
                                                                <td className="py-0.5 pr-2 text-blue-400">{r.isStart ? 'Start' : r.runde}</td>
                                                                <td className="py-0.5 px-1 text-right">{r.isStart ? '—' : (r.fang || 0)}</td>
                                                                <td className="py-0.5 px-1 text-right text-green-400">{r.isStart ? '—' : `+${(r.fishRevenue || 0).toLocaleString()}€`}</td>
                                                                <td className="py-0.5 px-1 text-right">
                                                                    {r.isStart ? '—' : (() => {
                                                                        const net = (r.auctionSaleIncome || 0) - (r.auctionBuyCost || 0) + (r.quickSellIncome || 0) - (r.quickBuyCost || 0)
                                                                        return net === 0 ? <span className="text-blue-600">—</span>
                                                                            : <span className={net > 0 ? 'text-green-400' : 'text-red-400'}>{net > 0 ? '+' : ''}{net.toLocaleString()}€</span>
                                                                    })()}
                                                                </td>
                                                                <td className="py-0.5 px-1 text-right text-red-400">{r.isStart ? '—' : `−${(r.opCosts || 0).toLocaleString()}€`}</td>
                                                                <td className="py-0.5 px-1 text-right">
                                                                    {r.isStart ? '—' : (
                                                                        <span className={(r.zinsen || 0) >= 0 ? 'text-green-400' : 'text-red-400'}>
                                                                            {(r.zinsen || 0) >= 0 ? '+' : ''}{(r.zinsen || 0).toLocaleString()}€
                                                                        </span>
                                                                    )}
                                                                </td>
                                                                <td className="py-0.5 px-1 text-right text-red-400">
                                                                    {r.isStart ? '—' : ((r.orderCost || 0) > 0 ? `−${(r.orderCost || 0).toLocaleString()}€` : '—')}
                                                                </td>
                                                                <td className="py-0.5 pl-1 text-right font-bold">{(r.finalBalance ?? r.balance ?? 0).toLocaleString()}€</td>
                                                            </tr>
                                                        ))}
                                                        {dataRows.length > 0 && (
                                                            <tr className="border-t border-white/20 font-bold text-blue-200 bg-white/5">
                                                                <td className="py-1 pr-2">Total</td>
                                                                <td className="py-1 px-1 text-right">{totCatch}</td>
                                                                <td className="py-1 px-1 text-right text-green-400">+{totRev.toLocaleString()}€</td>
                                                                <td className={`py-1 px-1 text-right ${totMarket >= 0 ? 'text-green-400' : 'text-red-400'}`}>{totMarket >= 0 ? '+' : ''}{totMarket.toLocaleString()}€</td>
                                                                <td className="py-1 px-1 text-right text-red-400">−{totOp.toLocaleString()}€</td>
                                                                <td className="py-1 px-1 text-right">{totInt >= 0 ? '+' : ''}{totInt.toLocaleString()}€</td>
                                                                <td className="py-1 px-1 text-right text-red-400">−{totOrd.toLocaleString()}€</td>
                                                                <td className="py-1 pl-1 text-right">{team.bankBalance.toLocaleString()}€</td>
                                                            </tr>
                                                        )}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    )
                                })}

                            {gameState.verlauf.length > 0 && (
                                <div className="bg-white/10 rounded-xl p-3">
                                    <div className="flex justify-between items-center mb-2">
                                        <h3 className="font-bold text-sm">Income & Expenses per Year</h3>
                                        <div className="flex gap-1">
                                            {gameState.teams.map(t => (
                                                <button
                                                    key={t.name}
                                                    onClick={() => setSelectedTeamForIncome(t.name)}
                                                    className={`flex items-center gap-1 text-xs px-2 py-1 rounded transition-colors ${
                                                        selectedTeamForIncome === t.name
                                                            ? 'bg-white/20 text-white'
                                                            : 'bg-white/5 text-blue-300 hover:bg-white/15'
                                                    }`}
                                                >
                                                    <TeamDot farbe={t.farbe} />
                                                    <span>{t.name}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    {(() => {
                                        const incomeData = gameState.verlauf.map(v => {
                                            const rs = v[`${selectedTeamForIncome}_rs`]
                                            return {
                                                runde: v.runde,
                                                Revenue: rs?.fishRevenue ?? 0,
                                                'Op Costs': rs?.opCosts ?? 0,
                                                'Net Profit': (rs?.fishRevenue ?? 0) - (rs?.opCosts ?? 0),
                                            }
                                        })
                                        return (
                                            <ResponsiveContainer width="100%" height={200}>
                                                <BarChart data={incomeData} margin={{ top: 4, right: 8, left: -10, bottom: 0 }}>
                                                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                                                    <XAxis dataKey="runde" tick={{ fill: '#93c5fd', fontSize: 10 }} />
                                                    <YAxis tick={{ fill: '#93c5fd', fontSize: 10 }} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
                                                    <Tooltip
                                                        contentStyle={{ backgroundColor: '#1e3a5f', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 8, fontSize: 11 }}
                                                        formatter={(value, name) => [`${value.toLocaleString()}€`, name]}
                                                        labelFormatter={label => `Round ${label}`}
                                                    />
                                                    <Legend wrapperStyle={{ fontSize: 10, color: '#93c5fd' }} />
                                                    <Bar dataKey="Revenue" fill="#22c55e" radius={[2, 2, 0, 0]} />
                                                    <Bar dataKey="Op Costs" fill="#ef4444" radius={[2, 2, 0, 0]} />
                                                    <Bar dataKey="Net Profit" fill="#3b82f6" radius={[2, 2, 0, 0]} />
                                                </BarChart>
                                            </ResponsiveContainer>
                                        )
                                    })()}
                                </div>
                            )}
                        </div>

                        {/* Right column: Graph + Fishery Data */}
                        <div className="w-[32%] flex-none flex flex-col gap-3">

                            <h3 className="text-xs font-medium text-blue-400 uppercase tracking-wide mb-1">Fishery Report</h3>

                            {/* FishGraph — component has its own bg-white/10 rounded-xl */}
                            <div style={{ height: 300 }}>
                                <FishGraph verlauf={gameState.verlauf} maxFisch={maxFischUI} />
                            </div>

                            {/* Fishery Data table */}
                            <div className="bg-white/10 rounded-xl p-3">
                                <h3 className="font-bold text-sm mb-2">Fishery Data</h3>
                                {gameState.verlauf.length === 0 ? (
                                    <p className="text-sm text-blue-400">No data yet – complete the first round.</p>
                                ) : (
                                    <table className="w-full text-sm border-collapse">
                                        <thead>
                                            <tr className="text-blue-400 border-b border-white/10">
                                                <th className="text-left py-1.5 pr-3 font-medium">Rnd</th>
                                                <th className="text-right py-1.5 px-2 font-medium">Stock</th>
                                                <th className="text-right py-1.5 px-2 font-medium">Catch</th>
                                                <th className="text-right py-1.5 pl-2 font-medium">Growth</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            <tr className="border-b border-white/5 text-blue-500">
                                                <td className="py-1 pr-3">Start</td>
                                                <td className="py-1 px-2 text-right">{(gameState.params?.startingFishStock ?? GAME_CONFIG.startFischbestand).toLocaleString()}</td>
                                                <td className="py-1 px-2 text-right">—</td>
                                                <td className="py-1 pl-2 text-right">—</td>
                                            </tr>
                                            {gameState.verlauf.map((v, i) => {
                                                const fishAfter = i + 1 < gameState.verlauf.length
                                                    ? (gameState.verlauf[i + 1].fischbestand ?? 0)
                                                    : gameState.fischbestand
                                                const growth = fishAfter - (v.fischbestand ?? 0) + (v.gesamtFang ?? 0)
                                                return (
                                                    <tr key={i} className={`border-b border-white/5 ${i % 2 !== 0 ? 'bg-white/5' : ''}`}>
                                                        <td className="py-1 pr-3 text-blue-400">{v.runde}</td>
                                                        <td className="py-1 px-2 text-right">{(v.fischbestand ?? 0).toLocaleString()}</td>
                                                        <td className="py-1 px-2 text-right text-red-300">{(v.gesamtFang ?? 0).toLocaleString()}</td>
                                                        <td className={`py-1 pl-2 text-right ${growth >= 0 ? 'text-green-300' : 'text-red-300'}`}>
                                                            {growth >= 0 ? '+' : ''}{growth.toLocaleString()}
                                                        </td>
                                                    </tr>
                                                )
                                            })}
                                        </tbody>
                                    </table>
                                )}
                            </div>

                            {gameState.verlauf.length > 0 && (
                                <div className="bg-white/10 rounded-xl p-3">
                                    <h3 className="font-bold text-sm mb-2">Fish per Ship per Year</h3>
                                    {(() => {
                                        const LINE_COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#f97316']
                                        const fishPerShipData = gameState.verlauf.map(v => {
                                            const entry = { runde: v.runde }
                                            gameState.teams.forEach(team => {
                                                const rs = v[`${team.name}_rs`]
                                                if (rs) {
                                                    const deployed = Math.max(1, (rs.coastalShips || 0) + (rs.deepSeaShips || 0))
                                                    entry[team.name] = +((rs.fang || 0) / deployed).toFixed(2)
                                                }
                                            })
                                            return entry
                                        })
                                        return (
                                            <ResponsiveContainer width="100%" height={180}>
                                                <LineChart data={fishPerShipData} margin={{ top: 4, right: 8, left: -10, bottom: 0 }}>
                                                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                                                    <XAxis dataKey="runde" tick={{ fill: '#93c5fd', fontSize: 10 }} />
                                                    <YAxis tick={{ fill: '#93c5fd', fontSize: 10 }} />
                                                    <Tooltip
                                                        contentStyle={{ backgroundColor: '#1e3a5f', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 8, fontSize: 11 }}
                                                        formatter={(value, name) => [`${value} fish/ship`, name]}
                                                        labelFormatter={label => `Round ${label}`}
                                                    />
                                                    <Legend wrapperStyle={{ fontSize: 10, color: '#93c5fd' }} />
                                                    {gameState.teams.map((team, i) => (
                                                        <Line key={team.name} type="monotone" dataKey={team.name} stroke={LINE_COLORS[i % LINE_COLORS.length]} strokeWidth={2} dot={false} />
                                                    ))}
                                                </LineChart>
                                            </ResponsiveContainer>
                                        )
                                    })()}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* ── Tab 3: Market ─────────────────────────────────────────────── */}
                {activeTab === 'market' && (
                    <div className="p-3 flex gap-3">
                    <div className="flex-1 flex flex-col gap-3 min-w-0">

                        {/* Ship market summary */}
                        <div className="bg-white/10 rounded-xl p-3">
                            <h3 className="font-bold text-sm mb-2">Ship Market</h3>
                            <div className="grid grid-cols-2 gap-3 text-sm mb-3">
                                <div className="bg-white/5 rounded-lg p-2.5">
                                    <div className="text-xs text-blue-300 mb-0.5">Current market price</div>
                                    <div className="text-xl font-bold text-yellow-300 flex items-center gap-1.5">
                                        {marketShipPrice.toLocaleString()}€
                                        {prevMarketPrice != null && prevMarketPrice !== marketShipPrice && (
                                            <span className={`text-xs font-bold ${marketShipPrice > prevMarketPrice ? 'text-green-400' : 'text-red-400'}`}>
                                                {marketShipPrice > prevMarketPrice ? '↑' : '↓'} {Math.abs(marketShipPrice - prevMarketPrice).toLocaleString()}€
                                            </span>
                                        )}
                                    </div>
                                    <div className="text-xs text-blue-400 mt-0.5">per ship · buy or sell instantly</div>
                                </div>
                                <div className="bg-white/5 rounded-lg p-2.5">
                                    <div className="text-xs text-blue-300 mb-0.5">New ship (shipyard)</div>
                                    <div className="text-xl font-bold text-blue-300">{newShipPriceUI.toLocaleString()}€</div>
                                    <div className="text-xs text-blue-400 mt-0.5">{newShipPriceUI.toLocaleString()}€ each · arrives next round</div>
                                </div>
                            </div>
                            {activeTeam && (
                                <>
                                    {/* ── PRIMARY: Auction ─────────────────────────────────── */}
                                    <div className="bg-indigo-900/30 border border-indigo-400/30 rounded-xl p-3 mb-2">
                                        <div className="flex items-center gap-2 mb-3">
                                            <IconGavel className="w-4 h-4 text-indigo-300" />
                                            <span className="font-bold text-sm text-indigo-100">Ship Auction</span>
                                            <span className="text-xs text-indigo-400">— primary ship market · negotiate your price</span>
                                        </div>

                                        {/* List Ship for Sale */}
                                        {activeTeam.fleet > 1 && (
                                            <div className="bg-white/5 border border-indigo-400/20 rounded-lg p-2.5 mb-3">
                                                <div className="text-xs font-bold text-indigo-200 mb-2">List Ships for Sale</div>
                                                <div className="flex gap-2 items-end mb-2 flex-wrap">
                                                    <div>
                                                        <div className="text-xs text-blue-400 mb-1">{newListingCount > 1 ? 'Asking price (€, total)' : 'Asking price (€)'}</div>
                                                        <input
                                                            type="number"
                                                            min={1}
                                                            step={10}
                                                            value={newListingPrice}
                                                            onChange={e => setNewListingPrice(e.target.value === '' ? '' : parseInt(e.target.value) || '')}
                                                            className="w-24 bg-white/10 border border-white/20 rounded px-2 py-1 text-sm text-white"
                                                        />
                                                    </div>
                                                    <div>
                                                        <div className="text-xs text-blue-400 mb-1">Ships (max {activeTeam.fleet - 1})</div>
                                                        <input
                                                            type="number"
                                                            min={1}
                                                            max={activeTeam.fleet - 1}
                                                            value={newListingCount}
                                                            onChange={e => setNewListingCount(Math.max(1, Math.min(activeTeam.fleet - 1, parseInt(e.target.value) || 1)))}
                                                            className="w-16 bg-white/10 border border-white/20 rounded px-2 py-1 text-sm text-white"
                                                        />
                                                    </div>
                                                    {newListingCount > 1 && Number(newListingPrice) > 0 && (
                                                        <div className="text-xs text-blue-300 pb-1.5">= {Math.round(newListingPrice / newListingCount).toLocaleString()} €/ship</div>
                                                    )}
                                                    <button
                                                        onClick={handleListShip}
                                                        className="bg-indigo-500/40 hover:bg-indigo-500/60 border border-indigo-400/40 text-xs font-bold px-4 py-1.5 rounded-lg transition-colors text-indigo-100"
                                                    >
                                                        List for Auction
                                                    </button>
                                                </div>
                                                <div className="text-xs text-blue-400">
                                                    Ship removed immediately. 20s timer starts on first bid. All players see it live.
                                                </div>
                                            </div>
                                        )}

                                        {/* Real-time auction cards */}
                                        {(gameState.auctionListings || []).length > 0 && (
                                            <div className="space-y-2 mb-2">
                                                <div className="text-xs font-bold text-indigo-300 uppercase tracking-wide">Live Listings</div>
                                                {(gameState.auctionListings || []).map(listing => (
                                                    <AuctionListingCard
                                                        key={listing.id}
                                                        listing={listing}
                                                        mySlotIndex={mySlotIndex}
                                                        myBalance={activeTeam?.bankBalance ?? 0}
                                                        socket={socket}
                                                        roomCode={roomCode}
                                                    />
                                                ))}
                                            </div>
                                        )}

                                        {activeTeam.fleet <= 1 && (gameState.auctionListings || []).length === 0 && (
                                            <div className="text-xs text-indigo-400 italic">You need at least 2 ships to list one for sale.</div>
                                        )}
                                    </div>

                                    {/* ── SECONDARY: Quick Trade ───────────────────────────── */}
                                    <div className="bg-orange-500/5 border border-orange-400/20 rounded-lg p-2.5 mb-2">
                                        <div className="text-xs font-bold text-orange-300/90 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                                            <IconTag className="w-3.5 h-3.5" /> Quick Trade <span className="text-orange-500/70 font-normal normal-case tracking-normal">— emergency only · unfavorable prices</span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2">
                                            {/* Distress Sale */}
                                            <div className="bg-white/5 border border-white/10 rounded-lg p-2.5">
                                                <div className="text-xs font-bold text-orange-300 mb-1">Distress Sale <span className="text-blue-400 font-normal">({sellCount}/2 used)</span></div>
                                                <button
                                                    onClick={handleBootVerkaufen}
                                                    disabled={activeTeam.fleet <= 1 || sellCount >= 2}
                                                    className="w-full bg-white/15 hover:bg-white/25 disabled:opacity-40 disabled:cursor-not-allowed font-medium py-1.5 px-2 rounded-lg transition-colors text-xs text-blue-100 border border-white/10 mb-1.5"
                                                >
                                                    {sellCount >= 2 ? 'Used this round' : `Sell 1 Ship – receive ${distressSalePrice.toLocaleString()}€`}
                                                    {activeTeam.fleet <= 1 && sellCount < 2 && <span className="block text-xs text-blue-400 mt-0.5">(min. 1 ship)</span>}
                                                </button>
                                                <div className="text-xs text-orange-400/80">½ market price · max 2/round</div>
                                            </div>

                                            {/* Emergency Buy */}
                                            <div className="bg-white/5 border border-white/10 rounded-lg p-2.5">
                                                <div className="text-xs font-bold text-orange-300 mb-1">Emergency Buy <span className="text-blue-400 font-normal">({buyCount}/2 used)</span></div>
                                                <button
                                                    onClick={handleBootKaufen}
                                                    disabled={buyCount >= 2}
                                                    className="w-full bg-white/15 hover:bg-white/25 disabled:opacity-40 disabled:cursor-not-allowed font-medium py-1.5 px-2 rounded-lg transition-colors text-xs text-blue-100 border border-white/10 mb-1.5"
                                                >
                                                    {buyCount >= 2 ? 'Used this round' : `Buy 1 Ship – pay ${emergencyBuyPrice.toLocaleString()}€`}
                                                    {activeTeam.bankBalance < emergencyBuyPrice && buyCount < 2 && <span className="block text-xs text-orange-400 mt-0.5">(will go negative)</span>}
                                                </button>
                                                {buyConfirm && <div className="text-xs text-green-300 mb-1">+1 ship purchased for {emergencyBuyPrice.toLocaleString()}€</div>}
                                                <div className="text-xs text-orange-400/80">1.5× market price · max 2/round</div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="text-xs text-blue-400 space-y-0.5">
                                        <div>Max order this round: <span className="text-white font-medium">{Math.ceil(activeTeam.fleet / 2)} ships</span> (½ of your fleet of {activeTeam.fleet})</div>
                                        {(activeTeam.shipsInDelivery || 0) > 0 && (
                                            <div className="text-green-400">{activeTeam.shipsInDelivery} ship{activeTeam.shipsInDelivery !== 1 ? 's' : ''} from your order arriving this round</div>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>

                        {/* Fleet overview — sorted by net worth */}
                        <div className="bg-white/10 rounded-xl p-3">
                            <h3 className="font-bold text-sm mb-2">Fleet Overview</h3>
                            <div className="grid grid-cols-6 gap-x-2 text-xs text-blue-400 font-medium px-3 py-1 mb-1 border-b border-white/10">
                                <div>Rank</div>
                                <div>Team</div>
                                <div className="text-center">Ships</div>
                                <div className="text-right">Fleet Value</div>
                                <div className="text-right">Balance</div>
                                <div className="text-right">Net Worth</div>
                            </div>
                            {(() => {
                                const ranked = [...gameState.teams].sort((a, b) => b.netWorth - a.netWorth)
                                const RANKS = ['1st', '2nd', '3rd', '4th', '5th']
                                return (
                                    <div className="space-y-1">
                                        {ranked.map((team, rankIdx) => {
                                            const fleetValue = team.fleet * marketShipPrice
                                            const isLeader = rankIdx === 0
                                            const isMe = activeTeam && team.name === activeTeam.name
                                            return (
                                                <div key={team.name}
                                                    className={`grid grid-cols-6 gap-x-2 text-xs rounded-lg px-3 py-1.5 items-center ${isLeader ? 'bg-yellow-500/15 border border-yellow-400/20' : 'bg-white/5'} ${isMe ? 'ring-2 ring-cyan-400/50' : ''}`}
                                                    style={isMe ? { boxShadow: `inset 0 0 0 1px ${teamHex(team.farbe)}55` } : undefined}>
                                                    <div className={`font-bold ${isLeader ? 'text-yellow-300' : 'text-blue-500'}`}>{RANKS[rankIdx] ?? `${rankIdx + 1}th`}</div>
                                                    <div className={`flex items-center gap-1.5 font-bold truncate ${isLeader ? 'text-yellow-100' : ''}`}>
                                                        <TeamDot farbe={team.farbe} />{team.name} {team.istKI ? 'AI' : ''}
                                                        {isMe && <span className="text-[10px] font-bold text-cyan-300 bg-cyan-500/15 border border-cyan-400/30 px-1 py-0.5 rounded">You</span>}
                                                    </div>
                                                    <div className="text-center text-blue-200">{team.fleet}{(team.shipsInDelivery || 0) > 0 ? <span className="text-green-400"> +{team.shipsInDelivery}</span> : ''}</div>
                                                    <div className="text-right text-yellow-300">{fleetValue.toLocaleString()}€</div>
                                                    <div className="text-right text-blue-200">{team.bankBalance.toLocaleString()}€</div>
                                                    <div className={`text-right font-bold ${isLeader ? 'text-yellow-200' : 'text-white'}`}>{team.netWorth.toLocaleString()}€</div>
                                                </div>
                                            )
                                        })}
                                    </div>
                                )
                            })()}
                        </div>

                    </div>

                    {/* Right column — price history & auction history */}
                    <div className="w-[32%] flex-none flex flex-col gap-3">

                        {/* Ship Market Price History */}
                        {gameState.verlauf.some(v => v.marketShipPrice != null) && (
                            <div className="bg-white/10 rounded-xl p-3">
                                <h3 className="font-bold text-sm mb-2">Ship Market Price History</h3>
                                {(() => {
                                    const priceData = gameState.verlauf
                                        .filter(v => v.marketShipPrice != null)
                                        .map(v => ({ runde: v.runde, Price: v.marketShipPrice }))
                                    return (
                                        <ResponsiveContainer width="100%" height={190}>
                                            <LineChart data={priceData} margin={{ top: 4, right: 8, left: -10, bottom: 0 }}>
                                                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                                                <XAxis dataKey="runde" tick={{ fill: '#93c5fd', fontSize: 10 }} />
                                                <YAxis tick={{ fill: '#93c5fd', fontSize: 10 }} domain={['auto', 'auto']} tickFormatter={v => `${v}€`} />
                                                <Tooltip
                                                    contentStyle={{ backgroundColor: '#1e3a5f', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 8, fontSize: 11 }}
                                                    formatter={v => [`${v.toLocaleString()}€`, 'Market Price']}
                                                    labelFormatter={label => `Round ${label}`}
                                                />
                                                <Line type="monotone" dataKey="Price" stroke="#f59e0b" strokeWidth={2} dot={false} />
                                            </LineChart>
                                        </ResponsiveContainer>
                                    )
                                })()}
                            </div>
                        )}

                        {/* Fleet value by team — visual complement to the Fleet Overview table */}
                        <div className="bg-white/10 rounded-xl p-3">
                            <h3 className="font-bold text-sm mb-2">Fleet Value by Team</h3>
                            {(() => {
                                const fleetValueData = gameState.teams.map(team => ({
                                    name: team.name,
                                    farbe: team.farbe,
                                    value: team.fleet * marketShipPrice,
                                }))
                                return (
                                    <ResponsiveContainer width="100%" height={190}>
                                        <BarChart data={fleetValueData} margin={{ top: 4, right: 8, left: -10, bottom: 0 }}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                                            <XAxis dataKey="name" tick={{ fill: '#93c5fd', fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={40} />
                                            <YAxis tick={{ fill: '#93c5fd', fontSize: 10 }} tickFormatter={v => `${v.toLocaleString()}€`} />
                                            <Tooltip
                                                contentStyle={{ backgroundColor: '#1e3a5f', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 8, fontSize: 11 }}
                                                formatter={v => [`${v.toLocaleString()}€`, 'Fleet Value']}
                                            />
                                            <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                                                {fleetValueData.map((entry, i) => (
                                                    <Cell key={i} fill={teamHex(entry.farbe)} />
                                                ))}
                                            </Bar>
                                        </BarChart>
                                    </ResponsiveContainer>
                                )
                            })()}
                        </div>

                        {/* Auction history */}
                        <div className="bg-white/10 rounded-xl p-3">
                            <h3 className="font-bold text-sm mb-2">Auction History</h3>
                            {(gameState.auctionHistory || []).length === 0 ? (
                                <p className="text-xs text-blue-400">No auction sales yet.</p>
                            ) : (
                                <div className="space-y-1">
                                    {[...(gameState.auctionHistory || [])].reverse().map((ev, i) => (
                                        <div key={i} className="flex justify-between text-xs bg-white/5 rounded px-2.5 py-1">
                                            <span className="text-blue-300">Round {ev.runde}</span>
                                            <span className="text-white">
                                                {ev.ships || 1} ship{(ev.ships || 1) !== 1 ? 's' : ''}
                                                {ev.sellerName ? ` (${ev.sellerName})` : ''} → {ev.kaeufer}
                                            </span>
                                            <span className="text-yellow-300">{lotPrice(ev.ships, ev.preis)}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                    </div>
                )}

            </div>
        </div>
    )
}

export default GamePage
