import { signed, cost } from '../../lib/format'
import { GAME_CONFIG } from '../../game/fishLogic'
import { shipCount, shipsLabel, lotPrice } from '../../game/listingFormat'
import {
    IconClipboard, IconFish, IconFishingRod, IconGavel, IconHourglass,
    IconNewspaper, IconRobot, IconShip,
} from '../icons'
import TeamDot from '../TeamDot'
import { catchPerShip } from '../../game/stockSignal'
import { agreementRecordsOf, ruleText } from '../../game/agreement'
import { useState } from 'react'
import { ChevronRight, Handshake, MessagesSquare } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useMediaQuery } from '../../hooks/useMediaQuery'

// Esc, outside clicks and swipes must not close the popup: only "Continue"
// does (it applies the new round state, see GamePage.handleWeiter).
const keepOpen = e => e.preventDefault()
// Scrolling body between header and Continue: the ScrollArea is a flex
// column and its viewport a shrinking flex item (its own height: 100% does
// not resolve here, the popup only has a max-height)
const SCROLL_BODY = 'flex-1 min-h-0 flex flex-col overflow-hidden [&>[data-slot=scroll-area-viewport]]:flex-1 [&>[data-slot=scroll-area-viewport]]:min-h-0'

// Popup after each round: summary strip, every visible team's account
// statement, fishery update and the round's market activity.
// `result` is built by useGameSocket (round-complete / game-ended). In the
// 'Original' information mode (result.stockHidden) stock, total catch and
// weather read "hidden" and only the own account statement is shown.
// Popup frame: Dialog from 768 px, bottom-sheet Drawer below; both have the
// same header, scrolling content (ScrollArea) and the Continue button.
export default function RoundSummaryModal({ result, mySlotIndex, params, showOtherCatches, maxFisch, newShipPrice, onContinue }) {
    const ownTeam = mySlotIndex != null ? result.teams[mySlotIndex] ?? null : null
    // "Other teams" open state lives here, so it survives a Dialog <-> Drawer
    // switch (resize, rotation). Closed by default; without an own team (no
    // slot) it starts open, as before.
    const [othersOpen, setOthersOpen] = useState(!ownTeam)
    const desktop = useMediaQuery('(min-width: 768px)')
    const title = `Round ${result.runde} Complete`
    const subtitle = `End of year ${result.runde}`
    const body = (
        <SummaryBody result={result} ownTeam={ownTeam} mySlotIndex={mySlotIndex} params={params}
            showOtherCatches={showOtherCatches} maxFisch={maxFisch} newShipPrice={newShipPrice}
            othersOpen={othersOpen} onOthersOpenChange={setOthersOpen} />
    )
    const continueButton = (
        <Button
            onClick={onContinue}
            className="w-full h-12 bg-primary hover:bg-teal-800 font-bold rounded-xl text-base text-white"
        >
            {/* The game always runs to the last round (no early end on collapse) */}
            {result.gameStateNachRunde?.phase === 'ende'
                ? 'View Final Results →'
                : `Continue to Round ${result.runde + 1} →`
            }
        </Button>
    )

    if (!desktop) return (
        // dismissible={false}: no swipe, outside click or Esc
        <Drawer open dismissible={false} repositionInputs={false}>
            <DrawerContent className="bg-blue-900 border-blue-700 text-white data-[vaul-drawer-direction=bottom]:max-h-[94dvh] data-[vaul-drawer-direction=bottom]:mt-0 [&>div:first-child]:hidden">
                <div className="px-3 pt-3 pb-2 text-center shrink-0">
                    <DrawerTitle className="text-xl font-bold text-white">{title}</DrawerTitle>
                    <DrawerDescription className="text-blue-200 text-xs">{subtitle}</DrawerDescription>
                </div>
                <ScrollArea className={SCROLL_BODY}>
                    <div className="px-3 pb-3">{body}</div>
                </ScrollArea>
                <div className="shrink-0 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/10 bg-blue-950/60">
                    {continueButton}
                </div>
            </DrawerContent>
        </Drawer>
    )

    return (
        // Rendered in place (no portal), so it also renders on the server
        // (render tests); fixed positioning puts it over the page.
        <DialogPrimitive.Root open modal>
            <DialogPrimitive.Overlay className="fixed inset-0 bg-black/70 z-50" />
            <DialogPrimitive.Content
                onEscapeKeyDown={keepOpen}
                onPointerDownOutside={keepOpen}
                onInteractOutside={keepOpen}
                className="fixed z-50 left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-2rem)] max-w-3xl lg:max-w-4xl max-h-[90dvh] flex flex-col bg-blue-900 border border-blue-700 rounded-xl shadow-2xl text-white outline-none"
            >
                <div className="px-5 pt-5 pb-3 text-center shrink-0">
                    <DialogPrimitive.Title className="text-xl font-bold mb-0.5">{title}</DialogPrimitive.Title>
                    <DialogPrimitive.Description className="text-blue-200 text-xs">{subtitle}</DialogPrimitive.Description>
                </div>
                <ScrollArea className={SCROLL_BODY}>
                    <div className="px-5 pb-4">{body}</div>
                </ScrollArea>
                <div className="shrink-0 px-5 pt-3 pb-5 border-t border-white/10">
                    {continueButton}
                </div>
            </DialogPrimitive.Content>
        </DialogPrimitive.Root>
    )
}

// Content of the popup: summary strip, every visible team's account
// statement, fishery update and the round's market activity.
function SummaryBody({ result, ownTeam, mySlotIndex, params, showOtherCatches, maxFisch, newShipPrice, othersOpen, onOthersOpenChange }) {
    // Other teams' statements: none in the 'Original' mode; AI teams only
    // when other catches are shown (unchanged visibility rule)
    const otherTeams = result.stockHidden ? [] : result.teams
        .map((team, slot) => ({ team, slot }))
        .filter(({ team, slot }) => slot !== mySlotIndex && team.roundSummary && (showOtherCatches || !team.istKI))
    return (
        <>
                <RoundStatsStrip result={result} />

                {/* One column on phones, results | fishery & market from sm */}
                <div className="flex flex-col sm:flex-row gap-3">
                {/* YOUR RESULTS */}
                <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold text-blue-200 uppercase tracking-wider mb-2 flex items-center gap-1.5"><IconFishingRod className="w-3.5 h-3.5" />Your Results</div>
                    {ownTeam && <TeamRoundSummary team={ownTeam} params={params} newShipPrice={newShipPrice} isOwn />}
                    {otherTeams.length > 0 && (
                        <Collapsible open={othersOpen} onOpenChange={onOthersOpenChange} className="group/others mt-3">
                            <CollapsibleTrigger className="cursor-pointer select-none flex items-center gap-1.5 text-xs font-bold text-blue-200 uppercase tracking-wider py-2 max-sm:min-h-11 hover:text-white">
                                <ChevronRight aria-hidden="true" className="size-3.5 transition-transform group-data-[state=open]/others:rotate-90" />
                                Other teams ({otherTeams.length})
                            </CollapsibleTrigger>
                            <CollapsibleContent className="mt-1">
                                {otherTeams.map(({ team, slot }) => (
                                    <TeamRoundSummary key={slot} team={team} params={params} newShipPrice={newShipPrice} />
                                ))}
                            </CollapsibleContent>
                        </Collapsible>
                    )}
                </div>

                {/* Right column — fishery update & market activity */}
                <div className="w-full sm:w-[38%] sm:flex-none flex flex-col gap-3 self-stretch">

                {result.stockHidden ? <HiddenFisheryUpdate ownTeam={ownTeam} /> : <FisheryUpdate result={result} />}

                <AgreementSummary result={result} mySlotIndex={mySlotIndex} />

                <TalkToTeams result={result} mySlotIndex={mySlotIndex} />

                <MarketActivityFeed result={result} />

                {!result.stockHidden && result.neuerFischbestand < maxFisch * 0.40 && (
                    <div className="bg-orange-500/20 border border-orange-400/40 rounded-lg p-2.5 text-xs text-orange-200 text-center">
                        <strong>Warning:</strong> Fish stock is below 40% — sustainable yields are at risk!
                    </div>
                )}
                </div>
                </div>
        </>
    )
}

// At-a-glance summary strip
function RoundStatsStrip({ result }) {
    const totalDelivered = result.roundDeliveries.reduce((s, d) => s + d.count, 0)
    const tradedShips = (result.auctionEvents || []).filter(e => e.erfolg).length
        + (result.listingEvents || []).reduce((s, e) => s + (e.erfolg ? e.ships : 0), 0)
    const stats = [
        { Icon: IconFishingRod, label: 'Total catch', value: result.stockHidden ? 'hidden' : `${(result.gesamtFang || 0).toLocaleString()}\u00a0fish` },
        { Icon: IconFish, label: 'Fish stock', value: result.stockHidden ? 'hidden' : Math.max(0, result.neuerFischbestand).toLocaleString(), delta: result.fischDelta },
        { Icon: IconShip, label: 'Ships delivered', value: totalDelivered > 0 ? `+${totalDelivered}` : '—' },
        { Icon: IconGavel, label: 'Ships traded', value: tradedShips > 0 ? tradedShips : '—' },
    ]
    return (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
            {stats.map((s, i) => (
                <div key={i} className="bg-white/10 rounded-lg p-2 text-center">
                    <div className="w-7 h-7 mx-auto rounded-lg bg-cyan-500/20 flex items-center justify-center mb-1 text-cyan-200"><s.Icon className="w-4 h-4" /></div>
                    <div className="text-[11px] text-blue-200">{s.label}</div>
                    <div className="text-sm font-bold text-white">
                        {s.value}
                        {s.delta != null && s.delta !== 0 && (
                            <span className={`ml-1 text-xs font-bold ${s.delta >= 0 ? 'text-green-200' : 'text-red-200'}`}>
                                {signed(s.delta)}
                            </span>
                        )}
                    </div>
                </div>
            ))}
        </div>
    )
}

// Account statement of one team for the round (team.roundSummary)
function TeamRoundSummary({ team, params, newShipPrice, isOwn = false }) {
    const s = team.roundSummary
    if (!s) return null
    const fishP = params?.fishPrice ?? GAME_CONFIG.fischPreis
    const intRate = params?.interestRate ?? GAME_CONFIG.zinsRate
    return (
        <div className={`rounded-lg p-3 mb-2 last:mb-0 ${isOwn ? 'bg-cyan-400/[0.08] ring-2 ring-cyan-400/50' : 'bg-white/10'}`}>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mb-2">
                <span className="font-bold text-sm flex items-center gap-1.5"><TeamDot farbe={team.farbe} />{team.name}</span>
                {isOwn && <span className="shrink-0 text-[10px] font-bold text-cyan-200 bg-cyan-500/15 border border-cyan-400/30 px-1 py-0.5 rounded">You</span>}
                {team.istKI && <span className="text-xs text-blue-200 flex items-center gap-1"><IconRobot className="w-3 h-3" />AI</span>}
                {s.deliveredShips > 0 ? (
                    <span className="text-xs text-green-200 ml-auto">+{shipCount(s.deliveredShips, 'new')} delivered, ready next round</span>
                ) : team.shipsInDelivery > 0 && (
                    <span className="text-xs text-green-200 ml-auto">+{shipCount(team.shipsInDelivery)} arriving next round</span>
                )}
            </div>
            <div className="space-y-0.5 text-xs">
                <div className="flex justify-between gap-2 text-blue-200">
                    <span>Balance at start of round</span>
                    <span className="text-white">{s.startBalance.toLocaleString()}&nbsp;€</span>
                </div>
                {(s.auctionSaleIncome || 0) > 0 && (
                    <div className="flex justify-between gap-2 text-blue-200">
                        <span>Auction sale income</span>
                        <span className="text-green-200">{signed(s.auctionSaleIncome, '€')}</span>
                    </div>
                )}
                {(s.auctionBuyCost || 0) > 0 && (
                    <div className="flex justify-between gap-2 text-blue-200">
                        <span>Auction purchase cost</span>
                        <span className="text-red-200">{cost(s.auctionBuyCost, '€')}</span>
                    </div>
                )}
                {(s.quickSellIncome || 0) > 0 && (
                    <div className="flex justify-between gap-2 text-blue-200">
                        <span>Quick sell (distress, ½ price)</span>
                        <span className="text-green-200">{signed(s.quickSellIncome, '€')}</span>
                    </div>
                )}
                {(s.quickBuyCost || 0) > 0 && (
                    <div className="flex justify-between gap-2 text-blue-200">
                        <span>Quick buy (emergency, 1.5× price)</span>
                        <span className="text-red-200">{cost(s.quickBuyCost, '€')}</span>
                    </div>
                )}
                <div className="flex justify-between gap-2 text-blue-200">
                    <span>Operating costs ({s.harborShips}H / {s.coastalShips}C / {s.deepSeaShips}D ships)</span>
                    <span className="text-red-200">{cost(s.opCosts, '€')}</span>
                </div>
                {s.requestedAllocation && (
                    <div className="text-[11px] text-amber-300 pl-2">
                        Allocation corrected to your fleet of {shipCount(s.deployedShips)} (submitted {s.requestedAllocation.harbor}H / {s.requestedAllocation.coastal}C / {s.requestedAllocation.deep}D; unassigned ships stay in the harbor)
                    </div>
                )}
                <div className="flex justify-between gap-2 text-blue-200">
                    <span>Fish caught: {s.fang}&nbsp;fish × {fishP}&nbsp;€/fish{s.catchFactor != null && s.catchFactor < 1 ? ` (limited by fish stock: ${Math.round(s.catchFactor * 100)}% of normal catch)` : ''}</span>
                    <span className="text-green-200">{signed(s.fishRevenue, '€')}</span>
                </div>
                <div className="flex justify-between gap-2 text-blue-200">
                    <span>Interest ({s.minBalance >= 0 ? `+${(intRate * 100).toFixed(0)}%` : '−5%'} on {s.minBalance.toLocaleString()}&nbsp;€ min balance)</span>
                    <span className={s.zinsen >= 0 ? 'text-green-200' : 'text-red-200'}>{signed(s.zinsen, '€')}</span>
                </div>
                {s.actualOrder > 0 && (
                    <div className="flex justify-between gap-2 text-blue-200">
                        <span>Ship orders ({s.actualOrder} × {(s.newShipPrice ?? newShipPrice).toLocaleString()}&nbsp;€)</span>
                        <span className="text-red-200">{cost(s.orderCost, '€')}</span>
                    </div>
                )}
                <div className="flex justify-between font-bold text-sm pt-1.5 border-t border-white/15 mt-1">
                    <span>Final balance</span>
                    <span>{s.finalBalance.toLocaleString()}&nbsp;€</span>
                </div>
            </div>
        </div>
    )
}

// FISHERY UPDATE
function FisheryUpdate({ result }) {
    const naturalGrowth = result.neuerFischbestand - result.alterFischbestand + (result.gesamtFang || 0)
    return (
        <div className="shrink-0">
            <div className="text-xs font-bold text-blue-200 uppercase tracking-wider mb-2 flex items-center gap-1.5"><IconFish className="w-3.5 h-3.5" />Fishery Update</div>
            <div className={`rounded-lg p-3 ${result.fischDelta < 0 ? 'bg-red-500/20 border border-red-400/30' : 'bg-green-500/15 border border-green-400/20'}`}>
                <div className="grid grid-cols-2 gap-x-3 text-xs leading-relaxed mb-2">
                    <div className="text-blue-200">Total catch: <span className="text-white font-bold">{(result.gesamtFang || 0).toLocaleString()}&nbsp;fish</span></div>
                    <div className="text-blue-200">Weather factor: <span className="text-white font-bold">{result.wetterfaktor != null ? result.wetterfaktor.toFixed(2) : '—'}×</span></div>
                    <div className="text-blue-200">Natural growth: <span className={naturalGrowth >= 0 ? 'text-green-200' : 'text-red-200'}>{signed(naturalGrowth, 'fish')}</span></div>
                    <div className="text-blue-200">Net stock change: <span className={result.fischDelta >= 0 ? 'text-green-200' : 'text-red-200'}>{signed(result.fischDelta, 'fish')}</span></div>
                </div>
                <div className={`font-bold text-sm text-center ${result.fischDelta < 0 ? 'text-red-200' : 'text-green-200'}`}>
                    Fish stock: {Math.max(0, result.alterFischbestand).toLocaleString()} → {Math.max(0, result.neuerFischbestand).toLocaleString()}
                </div>
            </div>
        </div>
    )
}

// FISHERY UPDATE in the 'Original' information mode: stock, growth, total
// catch and weather are hidden; the own catch per ship is the only signal.
function HiddenFisheryUpdate({ ownTeam }) {
    const own = catchPerShip(ownTeam?.roundSummary)
    return (
        <div className="shrink-0">
            <div className="text-xs font-bold text-blue-200 uppercase tracking-wider mb-2 flex items-center gap-1.5"><IconFish className="w-3.5 h-3.5" />Fishery Update</div>
            <div className="rounded-lg p-3 bg-white/5 border border-white/10 text-xs leading-relaxed">
                <div className="grid grid-cols-2 gap-x-3 mb-2">
                    <div className="text-blue-200">Total catch: <span className="text-blue-200">hidden</span></div>
                    <div className="text-blue-200">Weather factor: <span className="text-blue-200">hidden</span></div>
                    <div className="text-blue-200">Natural growth: <span className="text-blue-200">hidden</span></div>
                    <div className="text-blue-200">Fish stock: <span className="text-blue-200">hidden</span></div>
                </div>
                <div className="text-blue-200 text-center">
                    {own
                        ? <>Your catch per ship: <span className="text-white font-bold">{own.total.toFixed(1)}&nbsp;fish</span>
                            {' '}({own.coastal != null ? `coastal ${own.coastal.toFixed(1)}` : 'no coastal ships'} · {own.deep != null ? `deep sea ${own.deep.toFixed(1)}` : 'no deep-sea ships'}; max 15 / 25)</>
                        : 'Your ships stayed in the harbor: no signal of the fish stock this round.'}
                </div>
            </div>
        </div>
    )
}

// Merged Market Activity feed — deliveries, AI purchases, pending offers, auction & listing results
// Cooperation (learning objective 3, paper 3.2.3 negotiation rounds): every
// round, a nudge to talk to the other teams before the next decision. Only
// when at least one other team is played by a person (AI teams can't talk).
// The question changes with the round; the game has no rules of its own for
// agreements, they rest on trust.
const TALK_PROMPTS = [
    'Could you agree on a limit for the deep sea?',
    'Would a catch limit per team leave more fish for everyone next year?',
    'Should anyone hold off on ordering new ships?',
    'Did every team keep what you agreed? Compare the fleets.',
]
function TalkToTeams({ result, mySlotIndex }) {
    const humans = result.teams.filter((t, slot) => slot !== mySlotIndex && t.isRealHuman)
    if (humans.length === 0) return null
    const prompt = TALK_PROMPTS[(Math.max(1, result.runde) - 1) % TALK_PROMPTS.length]
    return (
        <div data-talk-card className="bg-cyan-500/10 border border-cyan-400/25 rounded-lg p-2.5 text-xs">
            <div className="font-bold text-cyan-100 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                <MessagesSquare aria-hidden="true" className="w-3.5 h-3.5" />Talk to the other teams
            </div>
            <p className="text-blue-100">{prompt} Agreements are allowed, but nothing enforces them.</p>
        </div>
    )
}

// Fishing agreement in this round: kept / broken per party. Full
// information: with the number of deep-sea ships; 'Original (hidden stock)':
// the server sends no numbers (deepSea null), only kept / broken.
function AgreementSummary({ result, mySlotIndex }) {
    const gs = result.gameStateNachRunde
    const records = gs ? agreementRecordsOf(gs, result.runde) : []
    if (records.length === 0) return null
    const teams = result.teams
    return (
        <div data-agreement-summary className="bg-white/5 border border-white/10 rounded-lg p-2.5 text-xs">
            <div className="font-bold text-blue-200 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                <Handshake aria-hidden="true" className="w-3.5 h-3.5" />Agreement
            </div>
            {records.map(({ agreement, parties }) => (
                <div key={agreement.id}>
                    <p className="text-blue-100 mb-1">{ruleText(agreement.limit)}</p>
                    <ul className="flex flex-col gap-0.5">
                        {parties.map(p => (
                            <li key={p.slot} data-agreement-kept={p.kept ? 'kept' : 'broken'} className="flex items-center gap-1.5 flex-wrap">
                                <TeamDot farbe={teams[p.slot]?.farbe} />
                                <span className="text-white">{teams[p.slot]?.name}{p.slot === mySlotIndex ? ' (you)' : ''}</span>
                                <span className={`font-bold ${p.kept ? 'text-green-200' : 'text-red-200'}`}>{p.kept ? 'kept' : 'broken'}</span>
                                {p.deepSea != null && (
                                    <span className="text-blue-100">· {p.deepSea} {p.deepSea === 1 ? 'ship' : 'ships'} in the deep sea</span>
                                )}
                                {p.byAI && <span className="text-blue-200">(played by the AI)</span>}
                            </li>
                        ))}
                    </ul>
                </div>
            ))}
        </div>
    )
}

function MarketActivityFeed({ result }) {
    const items = []
    result.roundDeliveries.forEach((d, i) => items.push({
        key: `del-${i}`, Icon: IconShip, color: 'text-green-200', farbe: d.farbe,
        text: `${d.name}: +${shipCount(d.count)} delivered`
    }))
    ;(result.aiShipPurchases || []).forEach((p, i) => items.push({
        key: `aip-${i}`, Icon: IconRobot, color: 'text-blue-200', farbe: p.farbe,
        text: `${p.name} purchased ${shipCount(p.count)} at auction (${p.price.toLocaleString()}\u00a0€ each)`
    }))
    ;(result.newPendingOffers || []).forEach((o, i) => items.push({
        key: `pend-${i}`, Icon: IconHourglass, color: 'text-yellow-200', farbe: o.sellerFarbe,
        text: `${o.sellerName} offered ${shipCount(o.count)} at auction — bid in the Market tab next round`
    }))
    result.auctionEvents.forEach((ev, i) => items.push({
        key: `auc-${i}`, Icon: IconGavel, color: ev.erfolg ? 'text-yellow-200' : 'text-blue-200',
        text: ev.erfolg
            ? `1\u00a0ship sold to ${ev.kaeufer} for ${ev.preis.toLocaleString()}\u00a0€`
            : 'No bid received – ship not sold'
    }))
    ;(result.listingEvents || []).forEach((ev, i) => items.push({
        key: `list-${i}`, Icon: IconClipboard, color: ev.erfolg ? 'text-indigo-200' : 'text-blue-200',
        text: ev.erfolg
            ? `${shipsLabel(ev.ships)} from ${ev.sellerName} sold to ${ev.kaeufer} for ${lotPrice(ev.ships, ev.preis)}`
            : `${shipCount(ev.ships)} from ${ev.sellerName} – no qualifying bid, returned to seller`
    }))

    return (
        <div className="bg-white/5 border border-white/10 rounded-lg p-2.5 flex-1 flex flex-col min-h-[8rem]">
            <div className="text-xs font-bold text-blue-200 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"><IconNewspaper className="w-3.5 h-3.5" />Market Activity</div>
            {items.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-xs text-blue-200 italic text-center px-4">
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
}
