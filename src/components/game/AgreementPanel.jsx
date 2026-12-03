import { useState } from 'react'
import { Handshake, Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import { Card } from '@/components/ui/card'
import TeamDot from '../TeamDot'
import {
    AGREEMENT_LIMIT_MIN, AGREEMENT_LIMIT_MAX, agreementsOf, currentAgreement, answerOf, isParty,
    partySlots, ruleText,
} from '../../game/agreement'

// Dashboard: non-binding fishing agreement (learning objective 3, Ostrom).
//   none      any human team can propose "max N ships per team in the deep
//             sea" (until the end of the game)
//   proposed  who proposed it, every human team's answer, Accept / Decline
//   active    the rule, the parties, who withdrew and when; Withdraw
// Nothing here is enforced: the server only records and shows it
// (src/game/agreement.js).
export default function AgreementPanel({ gameState, activeSlot, onPropose, onRespond, onWithdraw }) {
    const [limit, setLimit] = useState(2)
    const agreement = currentAgreement(gameState)
    const teams = gameState.teams
    // teams played by a human right now (AI teams are never parties)
    const humanSlots = teams.map((t, slot) => ({ t, slot })).filter(({ t }) => !t.istKI).map(({ slot }) => slot)
    const isFinalRound = gameState.runde >= gameState.maxRunden
    const name = slot => teams[slot]?.name ?? `Team ${slot + 1}`
    const myAnswer = agreement ? answerOf(agreement, activeSlot) : undefined
    const mine = agreement && isParty(agreement, activeSlot)
    // the last closed agreement (none open): what happened to it
    const last = !agreement ? agreementsOf(gameState).at(-1) : null

    return (
        <Card data-agreement-panel data-agreement-state={agreement?.status ?? 'none'}
            className={`ring-white/5 rounded-xl p-2.5 sm:p-3 flex flex-col gap-2 text-sm text-white ${agreement?.status === 'active' ? 'bg-cyan-500/15 border border-cyan-400/30' : 'bg-white/10'}`}>
            <h2 className="font-bold text-sm flex items-center gap-1.5">
                <Handshake aria-hidden="true" className="size-4 text-cyan-200" />
                Fishing agreement
                <span className="font-normal text-xs text-blue-200">· non-binding</span>
            </h2>

            {!agreement && (
                <>
                    {last && (
                        <p className="text-xs text-blue-100">
                            Last agreement ({ruleText(last.limit)}){' '}
                            {last.status === 'failed' ? `was not accepted by a second team (round ${last.endedRound}).` : `ended in round ${last.endedRound}.`}
                        </p>
                    )}
                    {last && <Withdrawals agreement={last} name={name} />}
                    <ProposeForm
                        limit={limit} setLimit={setLimit}
                        disabledReason={humanSlots.length < 2 ? 'Needs at least two human teams.'
                            : isFinalRound ? 'Too late: this is the last round.' : null}
                        onPropose={() => onPropose(limit)}
                    />
                </>
            )}

            {agreement?.status === 'proposed' && (
                <>
                    <p className="text-xs text-blue-100">
                        <strong className="text-white">{name(agreement.proposerSlot)}</strong> proposes:{' '}
                        <strong className="text-white">{ruleText(agreement.limit)}</strong>, until the end of the game.
                        It applies from the round after a second team accepts.
                    </p>
                    <Responses agreement={agreement} teams={teams} humanSlots={humanSlots} activeSlot={activeSlot} />
                    <Withdrawals agreement={agreement} name={name} />
                </>
            )}

            {agreement?.status === 'active' && (
                <div data-agreement-banner className="flex flex-col gap-1 text-xs text-blue-100">
                    <p className="text-sm">
                        <span className="text-cyan-100">Agreement:</span>{' '}
                        <strong className="text-white">{ruleText(agreement.limit)}</strong>
                        <span className="text-blue-100">
                            {agreement.activeFrom > gameState.runde ? ` · applies from round ${agreement.activeFrom}` : ` · in force since round ${agreement.activeFrom}`}
                        </span>
                    </p>
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>Parties:</span>
                        {partySlots(agreement).map(slot => (
                            <span key={slot} className="inline-flex items-center gap-1 text-white">
                                <TeamDot farbe={teams[slot]?.farbe} />{name(slot)}{slot === activeSlot ? ' (you)' : ''}
                            </span>
                        ))}
                    </p>
                    <Withdrawals agreement={agreement} name={name} />
                </div>
            )}

            {/* My part: answer an open proposal (or join an active agreement), or withdraw */}
            {agreement && (myAnswer === undefined || mine) && (
                <div className="flex flex-wrap items-center gap-2">
                    {myAnswer === undefined ? (
                        <>
                            {agreement.status === 'active' && <span className="basis-full text-xs text-blue-100">You can still join: it binds your team from the next round.</span>}
                            <Button onClick={() => onRespond(agreement.id, true)}
                                className="h-8 max-sm:min-h-11 px-3 rounded-lg bg-primary hover:bg-teal-800 text-white text-xs font-bold">
                                Accept
                            </Button>
                            <Button variant="outline" onClick={() => onRespond(agreement.id, false)}
                                className="h-8 max-sm:min-h-11 px-3 rounded-lg text-xs border-white/30 bg-transparent! text-white hover:bg-white/10! hover:text-white">
                                Decline
                            </Button>
                        </>
                    ) : (
                        <Button variant="outline" onClick={() => onWithdraw(agreement.id)}
                            className="h-8 max-sm:min-h-11 px-3 rounded-lg text-xs border-white/30 bg-transparent! text-white hover:bg-white/10! hover:text-white">
                            Withdraw from the agreement
                        </Button>
                    )}
                </div>
            )}

            <p className="text-xs text-blue-200">Nothing in the game enforces it. AI teams are not part of the agreement.</p>
        </Card>
    )
}

function ProposeForm({ limit, setLimit, disabledReason, onPropose }) {
    return (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-blue-100">
            <span>Propose: max</span>
            <ButtonGroup aria-label="Deep-sea limit" className="shrink-0">
                <Button variant="secondary" onClick={() => setLimit(Math.max(AGREEMENT_LIMIT_MIN, limit - 1))} disabled={limit <= AGREEMENT_LIMIT_MIN}
                    aria-label="Lower the limit"
                    className="size-8 max-sm:size-11 p-0 rounded-full bg-white/15 hover:bg-white/25 text-white disabled:opacity-30">
                    <Minus aria-hidden="true" />
                </Button>
                <span data-agreement-limit aria-live="polite" className="w-8 max-sm:w-10 flex items-center justify-center font-bold text-sm text-white bg-white/5 border-y border-white/10">{limit}</span>
                <Button variant="secondary" onClick={() => setLimit(Math.min(AGREEMENT_LIMIT_MAX, limit + 1))} disabled={limit >= AGREEMENT_LIMIT_MAX}
                    aria-label="Raise the limit"
                    className="size-8 max-sm:size-11 p-0 rounded-full bg-white/15 hover:bg-white/25 text-white disabled:opacity-30">
                    <Plus aria-hidden="true" />
                </Button>
            </ButtonGroup>
            <span>{limit === 1 ? 'ship' : 'ships'} per team in the deep sea, until the end of the game</span>
            <Button onClick={onPropose} disabled={disabledReason != null}
                className="h-8 max-sm:min-h-11 px-3 rounded-lg bg-primary hover:bg-teal-800 text-white text-xs font-bold disabled:opacity-50">
                Propose agreement
            </Button>
            {disabledReason && <span className="basis-full text-blue-200">{disabledReason}</span>}
        </div>
    )
}

// Every human team's answer to the proposal
function Responses({ agreement, teams, humanSlots, activeSlot }) {
    const slots = [...new Set([...humanSlots, ...Object.keys(agreement.responses).map(Number)])].sort((a, b) => a - b)
    return (
        <ul className="flex flex-wrap gap-1.5 text-xs" aria-label="Answers">
            {slots.map(slot => {
                const answer = answerOf(agreement, slot)
                const colour = answer === 'accepted' ? 'bg-green-500/15 text-green-100'
                    : answer === 'declined' ? 'bg-red-500/15 text-red-100' : 'bg-white/10 text-blue-100'
                return (
                    <li key={slot} data-agreement-answer={answer ?? 'waiting'} className={`flex items-center gap-1 rounded-full px-2 py-0.5 ${colour}`}>
                        <TeamDot farbe={teams[slot]?.farbe} />
                        <span>{teams[slot]?.name}{slot === activeSlot ? ' (you)' : ''}: {answer ?? 'waiting'}</span>
                    </li>
                )
            })}
        </ul>
    )
}

// Who withdrew and when (everyone sees it)
function Withdrawals({ agreement, name }) {
    if (!agreement.withdrawals?.length) return null
    return (
        <ul data-agreement-withdrawals className="text-xs text-amber-200">
            {agreement.withdrawals.map(w => (
                <li key={`${w.slot}-${w.runde}`}>
                    {name(w.slot)} {w.reason === 'left' ? 'left the game (and the agreement)' : 'withdrew'} in round {w.runde}
                </li>
            ))}
        </ul>
    )
}
