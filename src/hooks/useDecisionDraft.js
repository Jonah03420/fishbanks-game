import { useState, useEffect, useRef } from 'react'
import { berechneNetWorth } from '../game/fishLogic'

// The round decision the player is putting together on the game screen:
// zone allocation (harbor / coastal / deep sea), ship order and this round's
// quick trades (emergency buy / distress sale). Nothing is calculated here
// except the optimistic preview of the quick trades; the server decides.
export function useDecisionDraft({ gameState, setGameState, mySlotIndex, maxShipOrder, marketShipPrice, emergencyBuyPrice, distressSalePrice }) {
    const [currentHarbor, setCurrentHarbor] = useState(0)
    const [currentCoastal, setCurrentCoastal] = useState(0)
    // Default allocation: my whole fleet in the deep sea (my slot, not the first human team)
    const [currentDeepSea, setCurrentDeepSea] = useState(() => gameState.teams[mySlotIndex]?.fleet ?? 0)
    const [currentShipsOrdered, setCurrentShipsOrdered] = useState(0)
    const [buyConfirm, setBuyConfirm] = useState(false)
    const [pendingBuys, setPendingBuys] = useState(0)
    const [pendingSells, setPendingSells] = useState(0)
    // Always-current snapshot of this round's not-yet-submitted emergency buy/sell —
    // re-applied on top of server team data so 'listings-updated' broadcasts (which
    // carry the server's pre-decision balances) don't wipe the optimistic preview.
    const pendingAdjustRef = useRef({ slotIndex: null, buys: 0, sells: 0, buyPrice: 0, sellPrice: 0, marketShipPrice: 0 })

    // Active player = my assigned slot
    const activeSlot = mySlotIndex ?? null
    const activeTeam = activeSlot !== null ? gameState.teams[activeSlot] : null
    const fleetSize = activeTeam ? activeTeam.fleet : 0
    const totalAllocated = currentHarbor + currentCoastal + currentDeepSea
    const allAllocated = totalAllocated === fleetSize
    const safeShipsOrdered = Math.min(currentShipsOrdered, maxShipOrder)

    useEffect(() => {
        pendingAdjustRef.current = {
            slotIndex: mySlotIndex, buys: pendingBuys, sells: pendingSells,
            buyPrice: emergencyBuyPrice, sellPrice: distressSalePrice, marketShipPrice,
        }
    }, [mySlotIndex, pendingBuys, pendingSells, emergencyBuyPrice, distressSalePrice, marketShipPrice])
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

    // The decision as sent with 'submit-decision'
    function toDecision() {
        return {
            harborShips: currentHarbor,
            coastalShips: currentCoastal,
            deepSeaShips: currentDeepSea,
            shipsToBuy: pendingBuys,
            shipsToSell: pendingSells,
            newShipOrders: safeShipsOrdered,
        }
    }

    // After submitting: everything back to 0 until the next round starts
    function resetAfterSubmit() {
        setPendingBuys(0)
        setPendingSells(0)
        setCurrentHarbor(0)
        setCurrentCoastal(0)
        setCurrentDeepSea(0)
        setCurrentShipsOrdered(0)
    }

    // New round: whole fleet in the deep sea again, no order, no quick trades
    function resetForNewRound(fleet) {
        setCurrentHarbor(0)
        setCurrentCoastal(0)
        setCurrentDeepSea(fleet)
        setCurrentShipsOrdered(0)
        setPendingBuys(0)
        setPendingSells(0)
    }

    // When my fleet changes (ship listed/sold via auction), trim zone allocations so they
    // never exceed the fleet — prevents the "Allocate X ships first" deadlock.
    // Adjusting state on a prop change during render (React's documented pattern).
    const myFleet = mySlotIndex != null ? gameState.teams[mySlotIndex]?.fleet : undefined
    const [trimmedForFleet, setTrimmedForFleet] = useState(myFleet)
    if (myFleet !== trimmedForFleet) {
        setTrimmedForFleet(myFleet)
        const excess = myFleet != null ? (currentHarbor + currentCoastal + currentDeepSea) - myFleet : 0
        if (excess > 0) {
            let nh = currentHarbor, nc = currentCoastal, nd = currentDeepSea
            for (let i = 0; i < excess; i++) {
                if (nd > 0) nd--
                else if (nc > 0) nc--
                else if (nh > 0) nh--
            }
            setCurrentHarbor(nh)
            setCurrentCoastal(nc)
            setCurrentDeepSea(nd)
        }
    }

    return {
        currentHarbor, currentCoastal, currentDeepSea, setCurrentHarbor, setCurrentCoastal, setCurrentDeepSea,
        setCurrentShipsOrdered, safeShipsOrdered, totalAllocated, allAllocated, fleetSize,
        buyConfirm, buyCount, sellCount, pendingAdjustRef,
        handleBootKaufen, handleBootVerkaufen, toDecision, resetAfterSubmit, resetForNewRound,
    }
}
