import { teamHex } from '../../game/teamColors'
import { IconPlug, IconRobot } from '../icons'
import TeamDot from '../TeamDot'
import AnimatedNumber from '../AnimatedNumber'
import InfoTip from '../InfoTip'
import { ChevronRight } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { signed } from '../../lib/format'
import { shipCount } from '../../game/listingFormat'

// Shows a euro amount (rolling number), or "hidden" when the server withheld
// it (null: another team's balance / net worth in the 'Original' mode)
const euroOrHidden = v => v == null ? <span className="text-blue-200">hidden</span> : <AnimatedNumber value={v} suffix={'\u00a0€'} />

// Team cards (Dashboard tab): 3 per row on tablets, one row on desktop;
// auto-rows-fr gives every card the same height. Phones (< 640 px): only the
// own team's card, full width, and the other teams as a compact list
// (colour, name, net worth) in a collapsible "Other teams". Without an own
// team (no slot) phones show all cards, two per row, as before.
// The Net Worth info tooltip is shown once: on the own card (else the first).
// Delays (learning objective 1): new ships are paid when ordered but only fish
// from the next round on. The own card shows this round's order (draft or
// submitted: ownOrder) as "+2 ships arriving next round"; every card whose
// round summary is visible (all teams in 'Full information', only the own one
// in the hidden-stock mode) shows the ships that came from last round's order.
export default function TeamCards({ teams, activeSlot, marketShipPrice, runde, ownOrder = 0 }) {
    const hasOwn = activeSlot != null && teams[activeSlot] != null
    const tipSlot = hasOwn ? activeSlot : 0
    const others = teams.map((team, slot) => ({ team, slot })).filter(({ slot }) => slot !== activeSlot)
    return (
        <>
        <div className={`flex-none grid ${hasOwn ? 'grid-cols-1' : 'grid-cols-2'} sm:grid-cols-3 lg:grid-cols-none lg:grid-flow-col lg:auto-cols-fr auto-rows-fr gap-2`}>
            {teams.map((team, index) => {
                const isActive = index === activeSlot
                const fleetVal = team.fleet * marketShipPrice
                const rs = team.roundSummary
                const lastNetIncome = rs ? rs.fishRevenue - rs.opCosts : null
                return (
                    <Card
                        key={index}
                        data-team-card
                        className={`${hasOwn && !isActive ? 'max-sm:hidden' : ''} min-w-0 gap-0 rounded-xl px-2.5 sm:px-3 py-2.5 ring-white/10 text-base text-white transition-all border-l-4 ${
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
                                    {index === tipSlot && <InfoTip label="Net Worth">Net worth = balance + fleet × current market price per ship. The ranking is by net worth.</InfoTip>}
                                </span>
                                <span className="text-white text-sm ml-auto">{euroOrHidden(team.netWorth)}</span>
                            </div>
                        </div>
                        {isActive && ownOrder > 0 && (
                            <div data-ships-on-order className="text-xs text-green-200 mb-0.5">+{shipCount(ownOrder)} arriving next round</div>
                        )}
                        {(rs?.deliveredShips ?? 0) > 0 && (
                            <div data-ships-delivered className="text-xs text-green-200 mb-0.5">+{shipCount(rs.deliveredShips)} in service (ordered Rnd {runde - 1})</div>
                        )}
                        {rs && (
                            <div className="text-xs border-t border-white/10 pt-0.5 mt-0.5 text-blue-200">
                                Rnd {runde - 1}: {rs.fang}&nbsp;fish ·{' '}
                                <span className={lastNetIncome >= 0 ? 'text-green-200' : 'text-red-200'}>
                                    {signed(lastNetIncome, '€')}
                                </span>
                            </div>
                        )}
                    </Card>
                )
            })}
        </div>
        {hasOwn && others.length > 0 && <OtherTeamsList others={others} />}
        </>
    )
}

// Phones only: the other teams as one compact row each (closed by default)
function OtherTeamsList({ others }) {
    return (
        <Collapsible className="group/others sm:hidden rounded-xl bg-white/8 ring-1 ring-white/10 px-3">
            <CollapsibleTrigger className="w-full min-h-11 cursor-pointer select-none flex items-center gap-1.5 text-xs font-bold text-blue-200 uppercase tracking-wider hover:text-white">
                <ChevronRight aria-hidden="true" className="size-3.5 transition-transform group-data-[state=open]/others:rotate-90" />
                Other teams ({others.length})
                <span className="ml-auto normal-case tracking-normal font-medium">Net Worth</span>
            </CollapsibleTrigger>
            <CollapsibleContent>
                <ul className="pb-2">
                    {others.map(({ team, slot }) => (
                        <li key={slot} className="flex items-center gap-2 py-1.5 border-t border-white/10 text-sm">
                            <TeamDot farbe={team.farbe} />
                            <span className="min-w-0 truncate font-medium">{team.name}</span>
                            {team.istKI && (
                                <span className="inline-flex shrink-0">
                                    {team.disconnectedHuman
                                        ? <IconPlug className="w-3 h-3 text-orange-200" />
                                        : <IconRobot className="w-3 h-3 text-blue-200" />}
                                    <span className="sr-only">{team.disconnectedHuman ? 'Disconnected · AI playing' : 'AI'}</span>
                                </span>
                            )}
                            <span className="ml-auto shrink-0 font-bold tabular-nums">{euroOrHidden(team.netWorth)}</span>
                        </li>
                    ))}
                </ul>
            </CollapsibleContent>
        </Collapsible>
    )
}
