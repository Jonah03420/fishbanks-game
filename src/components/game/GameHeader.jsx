import TeamDot from '../TeamDot'

const GAME_TABS = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'reports',   label: 'Reports' },
    { id: 'market',    label: 'Market' },
]

const headerButton = 'max-sm:min-h-11 text-xs border px-3 py-1 rounded-full whitespace-nowrap'

// Top bar: my team, submitted counter, dev button, leave / end (host) buttons, round counter
export function GameHeader({ activeTeam, submittedCount, totalPlayers, devTools, onFastForward, onLeave, onEndGame, runde, maxRunden }) {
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
                    <span className="text-xs text-blue-300">Submitted:</span>
                    <span className="text-sm font-bold text-white">{submittedCount} / {totalPlayers}</span>
                </div>
            )}
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2 sm:gap-3">
                {/* Dev tools: only when the server runs with DEV_TOOLS=1 (never in production) */}
                {devTools && (
                    <button
                        onClick={onFastForward}
                        title="AI plays all remaining rounds for every team (host only, DEV_TOOLS=1)"
                        className={`${headerButton} bg-gray-800 hover:bg-gray-700 border-white/10 text-gray-300`}
                    >
                        DEV: fast-forward
                    </button>
                )}
                {onLeave && (
                    <button
                        onClick={onLeave}
                        title="Leave the game; the AI takes over your team"
                        className={`${headerButton} bg-white/5 hover:bg-white/15 border-white/20 text-blue-100`}
                    >
                        Leave game
                    </button>
                )}
                {onEndGame && (
                    <button
                        onClick={onEndGame}
                        title="End the game for everyone after the last completed round (host only)"
                        className={`${headerButton} bg-red-600/20 hover:bg-red-600/40 border-red-400/40 text-red-100`}
                    >
                        End game
                    </button>
                )}
                <div className="text-right">
                    <div className="text-xs text-blue-200 leading-none">Round</div>
                    <div className="text-xl font-bold leading-tight">{runde} / {maxRunden}</div>
                </div>
            </div>
        </div>
        </div>
    )
}

export function TabBar({ activeTab, onTabChange }) {
    return (
        <div className="flex-none border-b border-white/10 bg-blue-950/40">
        <div className="w-full max-w-[1440px] mx-auto flex">
            {GAME_TABS.map(tab => (
                <button
                    key={tab.id}
                    onClick={() => onTabChange(tab.id)}
                    className={`flex-1 sm:flex-none px-5 py-2 max-sm:min-h-11 text-sm font-medium transition-colors border-b-2 ${
                        activeTab === tab.id
                            ? 'border-cyan-400 text-white'
                            : 'border-transparent text-blue-400 hover:text-blue-200'
                    }`}
                >
                    {tab.label}
                </button>
            ))}
        </div>
        </div>
    )
}
