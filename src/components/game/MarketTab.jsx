import AuctionPanel from './AuctionPanel'
import QuickTrade from './QuickTrade'
import FleetOverview from './FleetOverview'
import { PriceHistoryChart, FleetValueChart } from './MarketCharts'
import AuctionHistory from './AuctionHistory'
import { ChartPlaceholder } from '../NoData'
import { shipCount } from '../../game/listingFormat'

// Tab 3: ship market (prices, auction, quick trade), fleet overview, charts, auction history
export default function MarketTab({
    gameState, activeSlot, activeTeam, mySlotIndex, socket, roomCode,
    marketShipPrice, prevMarketPrice, newShipPrice, emergencyBuyPrice, distressSalePrice, buyCount, sellCount,
    draft, listingDraft,
}) {
    return (
        // One column on phones and tablets, two on desktop
        <div className="p-2 sm:p-3 flex flex-col lg:flex-row gap-3">
        <div className="flex-1 flex flex-col gap-3 min-w-0">

            {/* Ship market summary */}
            <div className="bg-white/10 rounded-xl p-3">
                <h3 className="font-bold text-sm mb-2">Ship Market</h3>
                <div className="grid grid-cols-2 gap-3 text-sm mb-3">
                    <div className="bg-white/5 rounded-lg p-2.5">
                        <div className="text-xs text-blue-200 mb-0.5">Current market price</div>
                        <div className="text-xl font-bold text-yellow-300 flex items-center gap-1.5">
                            {marketShipPrice.toLocaleString()}&nbsp;€
                            {prevMarketPrice != null && prevMarketPrice !== marketShipPrice && (
                                <span className={`text-xs font-bold ${marketShipPrice > prevMarketPrice ? 'text-green-200' : 'text-red-200'}`}>
                                    {marketShipPrice > prevMarketPrice ? '↑' : '↓'} {Math.abs(marketShipPrice - prevMarketPrice).toLocaleString()}&nbsp;€
                                </span>
                            )}
                        </div>
                        <div className="text-xs text-blue-200 mt-0.5">per ship · buy or sell instantly</div>
                    </div>
                    <div className="bg-white/5 rounded-lg p-2.5">
                        <div className="text-xs text-blue-200 mb-0.5">New ship (shipyard)</div>
                        <div className="text-xl font-bold text-blue-200">{newShipPrice.toLocaleString()}&nbsp;€</div>
                        <div className="text-xs text-blue-200 mt-0.5">{newShipPrice.toLocaleString()}&nbsp;€ each · arrives next round</div>
                    </div>
                </div>
                {activeTeam && (
                    <>
                        <AuctionPanel
                            activeTeam={activeTeam}
                            listings={gameState.auctionListings || []}
                            mySlotIndex={mySlotIndex}
                            socket={socket}
                            roomCode={roomCode}
                            {...listingDraft}
                        />

                        <QuickTrade
                            activeTeam={activeTeam}
                            draft={draft}
                            buyCount={buyCount}
                            sellCount={sellCount}
                            emergencyBuyPrice={emergencyBuyPrice}
                            distressSalePrice={distressSalePrice}
                        />

                        <div className="text-xs text-blue-200 space-y-0.5">
                            <div>Max order this round: <span className="text-white font-medium">{shipCount(Math.ceil(activeTeam.fleet / 2))}</span> (½ of your fleet of {activeTeam.fleet})</div>
                            {(activeTeam.shipsInDelivery || 0) > 0 && (
                                <div className="text-green-200">{shipCount(activeTeam.shipsInDelivery)} from your order arriving this round</div>
                            )}
                        </div>
                    </>
                )}
            </div>

            <FleetOverview teams={gameState.teams} activeSlot={activeSlot} marketShipPrice={marketShipPrice} />

        </div>

        {/* Right column — price history & auction history */}
        <div className="w-full lg:w-[32%] lg:flex-none flex flex-col gap-3 min-w-0">

            {gameState.verlauf.some(v => v.marketShipPrice != null) ? (
                <PriceHistoryChart verlauf={gameState.verlauf} />
            ) : <ChartPlaceholder title="Ship Market Price History" />}

            <FleetValueChart teams={gameState.teams} marketShipPrice={marketShipPrice} />

            <AuctionHistory auctionHistory={gameState.auctionHistory} />
        </div>
        </div>
    )
}
