import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { rsKey } from '../../game/rules'
import TeamDot from '../TeamDot'
import { CHART_MARGIN, GRID_STROKE, AXIS_TICK, TOOLTIP_STYLE, LEGEND_STYLE, legendText, roundLabel } from './chartTheme'

const LINE_COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#f97316']

// Income & Expenses per Year of one selected team (team chooser above the chart).
// selectableSlots: teams whose data is visible (null = all teams).
export function IncomeChart({ gameState, selectableSlots = null, selectedTeamForIncome: selected, onSelectTeam }) {
    // A team whose data is hidden can't be the selected one
    const selectedTeamForIncome = selectableSlots && !selectableSlots.includes(selected) ? selectableSlots[0] : selected
    const incomeData = gameState.verlauf.map(v => {
        const rs = v[rsKey(selectedTeamForIncome)]
        return {
            runde: v.runde,
            Revenue: rs?.fishRevenue ?? 0,
            'Op Costs': rs?.opCosts ?? 0,
            'Net Profit': (rs?.fishRevenue ?? 0) - (rs?.opCosts ?? 0),
        }
    })
    return (
        <div className="bg-white/10 rounded-xl p-3">
            <div className="flex flex-wrap justify-between items-center gap-2 mb-2">
                <h3 className="font-bold text-sm">Income & Expenses per Year</h3>
                <div className="flex flex-wrap gap-1">
                    {gameState.teams.map((t, slot) => (selectableSlots && !selectableSlots.includes(slot)) ? null : (
                        <button
                            key={slot}
                            onClick={() => onSelectTeam(slot)}
                            className={`flex items-center gap-1 text-xs px-2 py-1 max-sm:min-h-11 rounded transition-colors ${
                                selectedTeamForIncome === slot
                                    ? 'bg-white/15 text-white'
                                    : 'bg-white/5 text-blue-200 hover:bg-white/15'
                            }`}
                        >
                            <TeamDot farbe={t.farbe} />
                            <span>{t.name}</span>
                        </button>
                    ))}
                </div>
            </div>
            <ResponsiveContainer width="100%" height={200}>
                <BarChart data={incomeData} margin={CHART_MARGIN}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis dataKey="runde" tick={AXIS_TICK} />
                    <YAxis tick={AXIS_TICK} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
                    <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        formatter={(value, name) => [`${value.toLocaleString()}\u00a0€`, name]}
                        labelFormatter={roundLabel}
                    />
                    <Legend wrapperStyle={LEGEND_STYLE} formatter={legendText} />
                    <Bar dataKey="Revenue" fill="#22c55e" radius={[2, 2, 0, 0]} />
                    <Bar dataKey="Op Costs" fill="#ef4444" radius={[2, 2, 0, 0]} />
                    <Bar dataKey="Net Profit" fill="#3b82f6" radius={[2, 2, 0, 0]} />
                </BarChart>
            </ResponsiveContainer>
        </div>
    )
}

// Fish per Ship per Year: catch per deployed (coastal + deep sea) ship, one line per team.
// slots: teams whose data is visible (null = all teams).
export function FishPerShipChart({ gameState, slots = null }) {
    const shown = slot => !slots || slots.includes(slot)
    const fishPerShipData = gameState.verlauf.map(v => {
        const entry = { runde: v.runde }
        gameState.teams.forEach((team, slot) => {
            const rs = v[rsKey(slot)]
            if (rs) {
                const deployed = Math.max(1, (rs.coastalShips || 0) + (rs.deepSeaShips || 0))
                entry[`t${slot}`] = +((rs.fang || 0) / deployed).toFixed(2)
            }
        })
        return entry
    })
    return (
        <div className="bg-white/10 rounded-xl p-3">
            <h3 className="font-bold text-sm mb-2">Fish per Ship per Year</h3>
            <ResponsiveContainer width="100%" height={180}>
                <LineChart data={fishPerShipData} margin={CHART_MARGIN}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis dataKey="runde" tick={AXIS_TICK} />
                    <YAxis tick={AXIS_TICK} />
                    <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        formatter={(value, name) => [`${value}\u00a0fish/ship`, name]}
                        labelFormatter={roundLabel}
                    />
                    <Legend wrapperStyle={LEGEND_STYLE} formatter={legendText} />
                    {gameState.teams.map((team, i) => shown(i) && (
                        <Line key={i} type="monotone" dataKey={`t${i}`} name={team.name} stroke={LINE_COLORS[i % LINE_COLORS.length]} strokeWidth={2} dot={false} />
                    ))}
                </LineChart>
            </ResponsiveContainer>
        </div>
    )
}
