import TeamCards from './TeamCards'
import FishStockPanel from './FishStockPanel'
import AllocationPanel from './AllocationPanel'
import { ZoneStats, ExpectedRound } from './ZoneStats'
import OrderPanel from './OrderPanel'
import AgreementPanel from './AgreementPanel'
import { currentAgreement, isBound, ruleText } from '../../game/agreement'
import { shipCount } from '../../game/listingFormat'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'

// Tab 1: team cards, fish stock and the decision panel (allocation, order, submit)
export default function DashboardTab({
    gameState, activeSlot, activeTeam, marketShipPrice, showFishStock, maxFisch, fishDichte, fishPct,
    draft, fleetSize, isFinalRound, maxShipOrder, newShipPrice,
    waitingForServer, submittedCount, totalPlayers, onSubmit, ownOrder, agreementActions,
}) {
    // My allocation breaks the fishing agreement I am bound by this round:
    // a warning before Confirm (confirming stays possible: nothing is enforced)
    const agreement = currentAgreement(gameState)
    const breaksAgreement = activeSlot != null && isBound(agreement, activeSlot, gameState.runde)
        && draft.currentDeepSea > agreement.limit
    return (
        <div className="p-2 sm:p-3 flex flex-col gap-2">

            <TeamCards teams={gameState.teams} activeSlot={activeSlot} marketShipPrice={marketShipPrice} runde={gameState.runde} ownOrder={ownOrder} />

            <FishStockPanel fischbestand={gameState.fischbestand} maxFisch={maxFisch} fishDichte={fishDichte} fishPct={fishPct} showFishStock={showFishStock} verlauf={gameState.verlauf} activeSlot={activeSlot} />

            {/* Non-binding fishing agreement (shown and monitored, never enforced) */}
            {activeTeam && agreementActions && (
                <AgreementPanel gameState={gameState} activeSlot={activeSlot} {...agreementActions} />
            )}

            {/* Decision panel */}
            {waitingForServer ? (
                <Card className="min-h-40 bg-white/10 ring-0 rounded-xl p-3 flex flex-col items-center justify-center gap-3 text-base text-white">
                    <p className="text-blue-200 text-sm font-medium">Decision submitted!</p>
                    {totalPlayers > 1 && (
                        <p className="text-blue-200 text-xs">Waiting for other players… {submittedCount} / {totalPlayers}</p>
                    )}
                    <Progress
                        value={totalPlayers > 0 ? (submittedCount / totalPlayers) * 100 : 50}
                        aria-label="Decisions submitted"
                        className="w-32 h-1.5 bg-white/20 [&>[data-slot=progress-indicator]]:bg-cyan-400 [&>[data-slot=progress-indicator]]:duration-300"
                    />
                </Card>
            ) : activeTeam ? (
                <Card className="bg-white/10 ring-white/5 rounded-xl p-2 sm:p-3 flex flex-col gap-2 text-base text-white">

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

                </Card>
            ) : (
                <div className="min-h-40 bg-white/10 rounded-xl p-3 flex items-center justify-center">
                    <p className="text-blue-200 text-center text-xs">All decisions submitted.<br />Processing round…</p>
                </div>
            )}

            {/* Phones: sticks to the bottom of the screen while scrolling */}
            {!waitingForServer && activeTeam && (
                <div className="flex-none max-sm:sticky max-sm:bottom-0 max-sm:z-20 max-sm:-mx-2 max-sm:px-2 max-sm:pt-2 max-sm:pb-[max(0.5rem,env(safe-area-inset-bottom))] max-sm:bg-blue-950/90 max-sm:backdrop-blur">
                {breaksAgreement && (
                    <p data-agreement-warning role="status" className="mb-2 bg-amber-500/15 border border-amber-400/40 rounded-lg px-2.5 py-1.5 text-xs text-amber-100">
                        <strong>You agreed to {ruleText(agreement.limit).replace(' per team', '')}</strong> – this allocation sends {draft.currentDeepSea}. You can still confirm: nothing enforces the agreement, but the other teams will see it.
                    </p>
                )}
                <Button
                    onClick={onSubmit}
                    disabled={!draft.allAllocated}
                    className="w-full h-auto bg-primary hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed font-bold py-2.5 max-sm:min-h-12 rounded-xl text-sm text-white"
                >
                    {draft.allAllocated ? `Confirm Round ${gameState.runde}` : `Allocate all ${shipCount(fleetSize)} first`}
                </Button>
                </div>
            )}
        </div>
    )
}
