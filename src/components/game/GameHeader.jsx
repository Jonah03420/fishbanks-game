import TeamDot from '../TeamDot'
import { CircleStop, Ellipsis, LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { TabsList, TabsTrigger } from '@/components/ui/tabs'

const GAME_TABS = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'reports',   label: 'Reports' },
    { id: 'market',    label: 'Market' },
]

const headerButton = 'h-7 max-sm:h-11 text-xs px-3 rounded-full whitespace-nowrap font-normal'

// Top bar: my team, submitted counter, dev button, "?" (how to play), leave / end (host) buttons, round counter
export function GameHeader({ activeTeam, submittedCount, totalPlayers, devTools, onFastForward, onLeave, onEndGame, onHelp, runde, maxRunden }) {
    return (
        <div className="flex-none border-b border-white/10">
        <div className="relative w-full max-w-[1440px] mx-auto flex flex-wrap justify-between items-center gap-x-3 gap-y-1 px-3 sm:px-4 py-2">
            <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-base font-bold shrink-0">Fish Banks Game</h1>
                {activeTeam && (
                    <span className="flex items-center gap-1.5 text-xs px-2 py-0.5 rounded font-medium bg-blue-500/30 text-blue-200 min-w-0 truncate">
                        <TeamDot farbe={activeTeam.farbe} />
                        {activeTeam.name} (You)
                    </span>
                )}
            </div>
            {totalPlayers > 1 && (
                <div className="order-last basis-full sm:basis-auto sm:order-none lg:absolute lg:left-1/2 lg:-translate-x-1/2 flex items-center gap-1.5">
                    <span className="text-xs text-blue-200">Submitted:</span>
                    <span className="text-sm font-bold text-white">{submittedCount} / {totalPlayers}</span>
                </div>
            )}
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2 sm:gap-3">
                {/* Dev tools: only when the server runs with DEV_TOOLS=1 (never in production) */}
                {devTools && (
                    <Button
                        variant="outline"
                        onClick={onFastForward}
                        title="AI plays all remaining rounds for every team (host only, DEV_TOOLS=1)"
                        className={`${headerButton} bg-gray-800! hover:bg-gray-700! border-white/10 text-gray-300`}
                    >
                        DEV: fast-forward
                    </Button>
                )}
                {onHelp && (
                    <Button
                        variant="outline"
                        onClick={onHelp}
                        aria-label="How to play"
                        title="How to play"
                        className={`${headerButton} w-7 max-sm:w-11 px-0! font-bold bg-white/5! hover:bg-white/15! border-white/20 text-blue-100 hover:text-white`}
                    >
                        ?
                    </Button>
                )}
                {/* Phones: "Leave game" / "End game" in the "⋯" menu (same
                    confirmation dialogs). modal={false}: the menu closes
                    without locking the page under the dialog it opens. */}
                {(onLeave || onEndGame) && (
                    <DropdownMenu modal={false}>
                        <DropdownMenuTrigger asChild>
                            <Button
                                variant="outline"
                                aria-label="Game menu"
                                className={`${headerButton} sm:hidden w-11 px-0! bg-white/5! hover:bg-white/15! border-white/20 text-blue-100 hover:text-white`}
                            >
                                <Ellipsis aria-hidden="true" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44 border border-white/15">
                            {onLeave && (
                                <DropdownMenuItem onSelect={onLeave} className="min-h-11 text-blue-100">
                                    <LogOut aria-hidden="true" />Leave game
                                </DropdownMenuItem>
                            )}
                            {onEndGame && (
                                <DropdownMenuItem onSelect={onEndGame} className="min-h-11 text-red-200 focus:text-red-100">
                                    <CircleStop aria-hidden="true" />End game
                                </DropdownMenuItem>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                )}
                {onLeave && (
                    <Button
                        variant="outline"
                        onClick={onLeave}
                        title="Leave the game; the AI takes over your team"
                        className={`${headerButton} max-sm:hidden bg-white/5! hover:bg-white/15! border-white/20 text-blue-100 hover:text-white`}
                    >
                        Leave game
                    </Button>
                )}
                {onEndGame && (
                    <Button
                        variant="outline"
                        onClick={onEndGame}
                        title="End the game for everyone after the last completed round (host only)"
                        className={`${headerButton} max-sm:hidden bg-red-600/20! hover:bg-red-600/40! border-red-400/40 text-red-100 hover:text-white`}
                    >
                        End game
                    </Button>
                )}
                <div className="text-right">
                    <div className="text-label leading-none">Round</div>
                    <div className="text-stat-sm leading-tight">{runde} / {maxRunden}</div>
                </div>
            </div>
        </div>
        </div>
    )
}

// Tab list (shadcn Tabs, role="tab"); the Tabs root and the panels are in
// GamePage.jsx. Same labels and order as before.
export function TabBar() {
    return (
        <div className="flex-none border-b border-white/10 bg-blue-950/40">
        <TabsList variant="line" className="w-full max-w-[1440px] mx-auto h-auto! p-0 gap-0 justify-start rounded-none">
            {GAME_TABS.map(tab => (
                <TabsTrigger
                    key={tab.id}
                    value={tab.id}
                    className="flex-1 sm:flex-none h-auto px-5 py-2 max-sm:min-h-11 rounded-none border-0 text-sm font-medium text-blue-200! hover:text-white! data-active:text-white! after:bottom-0! after:h-0.5 after:bg-cyan-400!"
                >
                    {tab.label}
                </TabsTrigger>
            ))}
        </TabsList>
        </div>
    )
}
