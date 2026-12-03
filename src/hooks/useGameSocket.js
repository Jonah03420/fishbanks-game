import { useState, useEffect, useRef } from 'react'
import { berechneNetWorth } from '../game/fishLogic'
import { syncServerClock } from '../game/serverClock'
import { lotLabel } from '../game/listingFormat'
import { showAuctionToast } from '../components/game/auctionToast'
import { agreementNotices } from '../game/agreement'

// Socket events of a running game (GamePage): submitted counter, round result
// popup, game end, round errors and live auction updates (+ toasts).
// The client only renders server state and sends decisions (server/round.js);
// there is no local round calculation.
export function useGameSocket({ socket, mySlotIndex, gameState, setGameState, initialFischbestand, initialWaitingForServer, pendingAdjustRef }) {
    const [rundenErgebnis, setRundenErgebnis] = useState(null)
    // true after a rejoin when this round's decision was already submitted
    const [waitingForServer, setWaitingForServer] = useState(initialWaitingForServer)
    const [submittedCount, setSubmittedCount] = useState(0)
    const [totalPlayers, setTotalPlayers] = useState(0)
    const prevFischRef = useRef(initialFischbestand)
    const prevListingsRef = useRef([])
    // current state for the agreement notices (names, the list before an update)
    const latestRef = useRef(gameState)
    useEffect(() => { latestRef.current = gameState })

    useEffect(() => {
        if (!socket) return

        function onDecisionReceived({ submitted, total }) {
            setSubmittedCount(submitted)
            setTotalPlayers(total)
        }

        function onRoundComplete({ gameState: newGS }) {
            if (import.meta.env.DEV) console.log('[round-complete] verlauf:', JSON.stringify(newGS.verlauf))
            if (mySlotIndex != null) newGS.playerIndex = mySlotIndex
            setRundenErgebnis(buildRoundResult(newGS, prevFischRef.current, newGS.runde - 1))
            prevFischRef.current = newGS.fischbestand
            setWaitingForServer(false)
            setSubmittedCount(0)
        }

        function onGameEnded({ gameState: newGS }) {
            if (mySlotIndex != null) newGS.playerIndex = mySlotIndex
            setRundenErgebnis(buildRoundResult(newGS, prevFischRef.current, newGS.runde))
            setWaitingForServer(false)
        }

        function onRoundError({ message }) {
            setWaitingForServer(false)
            alert(`Round error: ${message}`)
        }

        function onListingsUpdated({ listings, teams, auctionHistory, serverNow: sNow }) {
            syncServerClock(sNow)
            // Toast notifications — wrapped in try-catch so any error here never
            // blocks the state update below.
            try {
                const toasts = listingToasts(prevListingsRef.current, listings, mySlotIndex)
                // Sonner (AuctionToasts.jsx): shown for 5 s, same ids and texts
                toasts.forEach(showAuctionToast)
            } catch (e) {
                console.warn('Auction toast error (non-fatal):', e)
            } finally {
                prevListingsRef.current = listings
            }

            const mergedTeams = withPendingQuickTrades(teams, pendingAdjustRef.current)
            setGameState(prev => ({
                ...prev, auctionListings: listings, teams: mergedTeams,
                // Sales show up in the Auction History right away (older servers: kept)
                ...(Array.isArray(auctionHistory) ? { auctionHistory } : {}),
            }))
        }

        // Fishing agreements (src/game/agreement.js): a newer list replaces
        // the old one; a refused request is shown to the sender
        function onAgreementUpdated({ agreements, agreementRev }) {
            const prev = latestRef.current
            if ((prev?.agreementRev ?? 0) > (agreementRev ?? 0)) return
            try {
                agreementNotices(prev?.agreements, agreements, mySlotIndex, prev?.teams)
                    .forEach(n => showAuctionToast({ ...n, type: 'agreement' }))
            } catch (e) {
                console.warn('Agreement notice error (non-fatal):', e)
            }
            setGameState(prev => ((prev.agreementRev ?? 0) > (agreementRev ?? 0) ? prev
                : { ...prev, agreements: agreements || [], agreementRev }))
        }

        function onAgreementError({ message }) {
            showAuctionToast({ id: `agreement-error-${Date.now()}`, type: 'outbid', msg: message || 'Not possible.' })
        }

        socket.on('decision-received', onDecisionReceived)
        socket.on('agreement-updated', onAgreementUpdated)
        socket.on('agreement-error', onAgreementError)
        socket.on('round-complete', onRoundComplete)
        socket.on('game-ended', onGameEnded)
        socket.on('listings-updated', onListingsUpdated)
        socket.on('round-error', onRoundError)

        return () => {
            socket.off('decision-received', onDecisionReceived)
            socket.off('agreement-updated', onAgreementUpdated)
            socket.off('agreement-error', onAgreementError)
            socket.off('round-complete', onRoundComplete)
            socket.off('game-ended', onGameEnded)
            socket.off('listings-updated', onListingsUpdated)
            socket.off('round-error', onRoundError)
        }
    }, [socket, mySlotIndex, setGameState, pendingAdjustRef]) // pendingAdjustRef: a stable ref

    return {
        rundenErgebnis, setRundenErgebnis, prevFischRef,
        waitingForServer, setWaitingForServer, submittedCount, totalPlayers,
    }
}

// Data of the round result popup (RoundSummaryModal) from the server state
// after the round. fallbackRunde: round number if verlauf is empty.
// stockHidden: 'Original' information mode, the server sent no stock, total
// catch or weather (null) — those stay null here instead of defaulting to 0.
export function buildRoundResult(newGS, prevFisch, fallbackRunde) {
    const lastV = newGS.verlauf[newGS.verlauf.length - 1]
    const stockHidden = newGS.fischbestand == null
    const alterFisch = stockHidden ? null : (lastV?.fischbestand ?? prevFisch)
    return {
        runde: lastV?.runde ?? fallbackRunde,
        teams: newGS.teams,
        stockHidden,
        alterFischbestand: alterFisch,
        fischDelta: stockHidden ? null : newGS.fischbestand - alterFisch,
        neuerFischbestand: newGS.fischbestand,
        wetterfaktor: stockHidden ? null : (newGS.letzterWetterfaktor ?? lastV?.wetterfaktor),
        gesamtFang: stockHidden ? null : (newGS.letzterGesamtFang ?? lastV?.gesamtFang ?? 0),
        auctionEvents: newGS.letzteAuktionEvents || [],
        listingEvents: newGS.letzteListingEvents || [],
        roundDeliveries: newGS.roundDeliveries || [],
        aiShipPurchases: newGS.aiShipPurchases || [],
        newPendingOffers: newGS.pendingAuctionOffers || [],
        gameStateNachRunde: newGS,
    }
}

// Toasts for listing changes since the previous 'listings-updated':
// new listings of other teams, new top bids (on my listing / outbid / others).
function listingToasts(prev, listings, mySlotIndex) {
    const toasts = []
    for (const listing of listings) {
        const old = prev.find(l => l.id === listing.id)
        if (!old) {
            const isMine = listing.sellerSlot === mySlotIndex
            if (!isMine) {
                toasts.push({ id: `${listing.id}-new`, type: 'new', msg: `${listing.sellerName} listed ${lotLabel(listing.ships, listing.askingPrice)}` })
            }
        } else {
            const topBidChanged = listing.topBid != null && listing.topBid !== (old.topBid ?? null)
            if (topBidChanged) {
                const bidderName = listing.topBidderName
                const isSeller = listing.sellerSlot === mySlotIndex
                const wasTopBidder = old.topBidderSlot != null && old.topBidderSlot === mySlotIndex
                const isNewTopBidder = listing.topBidderSlot === mySlotIndex
                if (isSeller) {
                    toasts.push({ id: `${listing.id}-bid-${listing.topBid}`, type: 'bid', msg: `${bidderName} bid ${Number(listing.topBid).toLocaleString()}\u00a0€ on your listing` })
                } else if (wasTopBidder && !isNewTopBidder) {
                    toasts.push({ id: `${listing.id}-outbid-${listing.topBid}`, type: 'outbid', msg: `You were outbid by ${bidderName} (${Number(listing.topBid).toLocaleString()}\u00a0€)` })
                } else if (!isNewTopBidder) {
                    toasts.push({ id: `${listing.id}-bid-${listing.topBid}`, type: 'bid', msg: `${bidderName} bid ${Number(listing.topBid).toLocaleString()}\u00a0€ on ${listing.sellerName}'s listing` })
                }
            }
        }
    }
    return toasts
}

// Re-applies my not-yet-submitted quick trades (useDecisionDraft) on top of
// the server's team data.
function withPendingQuickTrades(teams, adj) {
    if (!(adj.slotIndex != null && (adj.buys > 0 || adj.sells > 0))) return teams
    return teams.map((t, i) => {
        if (i !== adj.slotIndex) return t
        const bankBalance = t.bankBalance - adj.buys * adj.buyPrice + adj.sells * adj.sellPrice
        const fleet = t.fleet + adj.buys - adj.sells
        return { ...t, bankBalance, fleet, netWorth: berechneNetWorth(bankBalance, fleet, adj.marketShipPrice) }
    })
}
