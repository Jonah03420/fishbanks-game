import { teamHex } from '../../game/teamColors'
import { IconPlug, IconRobot } from '../icons'
import TeamDot from '../TeamDot'
import AnimatedNumber from '../AnimatedNumber'
import InfoTip from '../InfoTip'
import { Card } from '@/components/ui/card'

// Shows a euro amount (rolling number), or "hidden" when the server withheld
// it (null: another team's balance / net worth in the 'Original' mode)
const euroOrHidden = v => v == null ? <span className="text-blue-200">hidden</span> : <AnimatedNumber value={v} suffix={'\u00a0€'} />

// Team cards (Dashboard tab): 2 per row on phones, 3 on tablets, one row on
// desktop; auto-rows-fr gives every card the same height.
export default function TeamCards({ teams, activeSlot, marketShipPrice, runde }) {
    return (
        <div className="flex-none grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-none lg:grid-flow-col lg:auto-cols-fr auto-rows-fr gap-2">
            {teams.map((team, index) => {
                const isActive = index === activeSlot
                const fleetVal = team.fleet * marketShipPrice
                const rs = team.roundSummary
                const lastNetIncome = rs ? rs.fishRevenue - rs.opCosts : null
                return (
                    <Card
                        key={index}
                        data-team-card
                        className={`min-w-0 gap-0 rounded-xl px-2.5 sm:px-3 py-2.5 ring-white/10 text-base text-white transition-all border-l-4 ${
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
                                        ? <IconPlug className="w-3 h-3 text-orange-200" />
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
                                    ? <span className="text-orange-200">Disconnected · AI playing</span>
                                    : <span className="text-blue-200">{team.aiDifficulty === 'hard' ? 'Hard AI' : 'Easy AI'}</span>
                                }
                            </div>
                        )}
                        <div className="text-xs space-y-0.5 mb-1">
                            <div className="flex flex-wrap justify-between gap-x-1">
                                <span className="text-blue-200">Balance</span>
                                <span className="text-white ml-auto">{euroOrHidden(team.bankBalance)}</span>
                            </div>
                            <div className="flex flex-wrap justify-between gap-x-1">
                                <span className="text-blue-200">Fleet</span>
                                <span className="text-yellow-300 ml-auto">{team.fleet} × {marketShipPrice.toLocaleString()}&nbsp;€ = {fleetVal.toLocaleString()}&nbsp;€</span>
                            </div>
                            <div className="border-t border-white/20" />
                            <div className="flex flex-wrap items-center justify-between gap-x-1 font-bold">
                                <span className="text-blue-200 inline-flex items-center gap-1">
                                    Net Worth
                                    <InfoTip label="Net Worth">Net worth = balance + fleet × current market price per ship. The ranking is by net worth.</InfoTip>
                                </span>
                                <span className="text-white text-sm ml-auto">{euroOrHidden(team.netWorth)}</span>
                            </div>
                        </div>
                        {(team.shipsInDelivery || 0) > 0 && (
                            <div className="text-xs text-green-200 mb-0.5">+{team.shipsInDelivery} arriving next round</div>
                        )}
                        {rs && (
                            <div className="text-xs border-t border-white/10 pt-0.5 mt-0.5 text-blue-200">
                                Rnd {runde - 1}: {rs.fang}&nbsp;fish ·{' '}
                                <span className={lastNetIncome >= 0 ? 'text-green-200' : 'text-red-200'}>
                                    {lastNetIncome >= 0 ? '+' : ''}{lastNetIncome.toLocaleString()}&nbsp;€
                                </span>
                            </div>
                        )}
                    </Card>
                )
            })}
        </div>
    )
}
