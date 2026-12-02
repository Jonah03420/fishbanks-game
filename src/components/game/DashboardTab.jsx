import TeamCards from './TeamCards'
import FishStockPanel from './FishStockPanel'
import AllocationPanel from './AllocationPanel'
import { ZoneStats, ExpectedRound } from './ZoneStats'
import OrderPanel from './OrderPanel'
import { shipCount } from '../../game/listingFormat'

// Tab 1: team cards, fish stock and the decision panel (allocation, order, submit)
export default function DashboardTab({
    gameState, activeSlot, activeTeam, marketShipPrice, showFishStock, maxFisch, fishDichte, fishPct,
    draft, fleetSize, isFinalRound, maxShipOrder, newShipPrice,
    waitingForServer, submittedCount, totalPlayers, onSubmit,
}) {
    return (
        <div className="p-2 sm:p-3 flex flex-col gap-2">

            <TeamCards teams={gameState.teams} activeSlot={activeSlot} marketShipPrice={marketShipPrice} runde={gameState.runde} />

            <FishStockPanel fischbestand={gameState.fischbestand} maxFisch={maxFisch} fishDichte={fishDichte} fishPct={fishPct} showFishStock={showFishStock} />

            {/* Decision panel */}
            {waitingForServer ? (
                <div className="min-h-40 bg-white/10 rounded-xl p-3 flex flex-col items-center justify-center gap-3">
                    <p className="text-blue-200 text-sm font-medium">Decision submitted!</p>
                    {totalPlayers > 1 && (
                        <p className="text-blue-200 text-xs">Waiting for other players… {submittedCount} / {totalPlayers}</p>
                    )}
                    <div className="w-32 h-1.5 bg-white/20 rounded-full overflow-hidden">
                        <div
                            className="h-full bg-cyan-400 rounded-full transition-all duration-300"
                            style={{ width: `${totalPlayers > 0 ? (submittedCount / totalPlayers) * 100 : 50}%` }}
                        />
                    </div>
                </div>
            ) : activeTeam ? (
                <div className="bg-white/10 border border-white/5 rounded-xl p-2 sm:p-3 flex flex-col gap-2">

                    <h2 className="font-bold text-sm">{activeTeam.name} – Ship Allocation</h2>

                    {(activeTeam.shipsInDelivery || 0) > 0 && (
                        <div className="bg-green-500/15 border border-green-400/30 rounded-lg px-2.5 py-1 text-xs text-green-200">
                            {shipCount(activeTeam.shipsInDelivery)} arriving this round from last round's order
                        </div>
                    )}

                    {/* Desktop: allocation | zone statistics, expected round | order */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                    <AllocationPanel draft={draft} fleetSize={fleetSize} />

                    <ZoneStats params={gameState.params} fishDichte={fishDichte} fishPct={fishPct} ownRoundSummary={activeTeam.roundSummary} />

                    <ExpectedRound
                        params={gameState.params} fishDichte={fishDichte}
                        harbor={draft.currentHarbor} coastal={draft.currentCoastal} deepSea={draft.currentDeepSea}
                    />

                    <OrderPanel
                        isFinalRound={isFinalRound}
                        newShipPrice={newShipPrice}
                        maxShipOrder={maxShipOrder}
                        safeShipsOrdered={draft.safeShipsOrdered}
                        bankBalance={activeTeam.bankBalance}
                        onSelect={draft.setCurrentShipsOrdered}
                    />
                    </div>

                </div>
            ) : (
                <div className="min-h-40 bg-white/10 rounded-xl p-3 flex items-center justify-center">
                    <p className="text-blue-200 text-center text-xs">All decisions submitted.<br />Processing round…</p>
                </div>
            )}

            {/* Phones: sticks to the bottom of the screen while scrolling */}
            {!waitingForServer && activeTeam && (
                <div className="flex-none max-sm:sticky max-sm:bottom-0 max-sm:z-20 max-sm:-mx-2 max-sm:px-2 max-sm:pt-2 max-sm:pb-[max(0.5rem,env(safe-area-inset-bottom))] max-sm:bg-blue-950/90 max-sm:backdrop-blur">
                <button
                    onClick={onSubmit}
                    disabled={!draft.allAllocated}
                    className="w-full bg-green-700 hover:bg-green-600 disabled:opacity-50 disabled:cursor-not-allowed font-bold py-2.5 max-sm:min-h-12 rounded-xl text-sm transition-colors"
                >
                    {draft.allAllocated ? `Confirm Round ${gameState.runde}` : `Allocate all ${shipCount(fleetSize)} first`}
                </button>
                </div>
            )}
        </div>
    )
}
