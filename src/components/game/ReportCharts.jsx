import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Legend } from 'recharts'
import { rsKey } from '../../game/rules'
import { teamChartColor } from '../../game/teamColors'
import TeamDot from '../TeamDot'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { CHART_MARGIN, GRID_STROKE, AXIS_TICK, LEGEND_STYLE, legendText, roundFromPayload, compactTick, eur } from './chartTheme'

// Revenue / costs / profit are not team series: they keep their own colours
// (keys with spaces can't be CSS variables, so the bars use the hex values)
const INCOME_CONFIG = {
    Revenue: { label: 'Revenue', color: '#22c55e' },
    OpCosts: { label: 'Op Costs', color: '#ef4444' },
    NetProfit: { label: 'Net Profit', color: '#3b82f6' },
}

// Income & Expenses per Year of one selected team (team chooser above the chart:
// a single-choice toggle group). selectableSlots: teams whose data is visible
// (null = all teams).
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
                <ToggleGroup
                    type="single"
                    spacing={1}
                    value={String(selectedTeamForIncome)}
                    onValueChange={v => { if (v !== '') onSelectTeam(Number(v)) }}
                    aria-label="Team shown in the income chart"
                    className="flex-wrap"
                >
                    {gameState.teams.map((t, slot) => (selectableSlots && !selectableSlots.includes(slot)) ? null : (
                        <ToggleGroupItem
                            key={slot}
                            value={String(slot)}
                            className="h-auto min-w-0 gap-1 text-xs font-normal px-2 py-1 max-sm:min-h-11 rounded bg-white/5 text-blue-200 hover:bg-white/15 hover:text-white data-[state=on]:bg-white/15 data-[state=on]:text-white"
                        >
                            <TeamDot farbe={t.farbe} />
                            <span>{t.name}</span>
                        </ToggleGroupItem>
                    ))}
                </ToggleGroup>
            </div>
            <ChartContainer config={INCOME_CONFIG} className="aspect-auto h-[200px] w-full">
                <BarChart data={incomeData} margin={CHART_MARGIN}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis dataKey="runde" tick={AXIS_TICK} />
                    <YAxis tick={AXIS_TICK} tickFormatter={compactTick} />
                    <ChartTooltip content={<ChartTooltipContent labelFormatter={roundFromPayload} valueFormatter={eur} />} />
                    <Legend wrapperStyle={LEGEND_STYLE} formatter={legendText} />
                    <Bar dataKey="Revenue" fill="#22c55e" radius={[2, 2, 0, 0]} />
                    <Bar dataKey="Op Costs" fill="#ef4444" radius={[2, 2, 0, 0]} />
                    <Bar dataKey="Net Profit" fill="#3b82f6" radius={[2, 2, 0, 0]} />
                </BarChart>
            </ChartContainer>
        </div>
    )
}

// Fish per Ship per Year: catch per deployed (coastal + deep sea) ship, one line
// per team in its team colour (--chart-1..6). slots: teams whose data is
// visible (null = all teams).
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
    const config = Object.fromEntries(gameState.teams.map((team, i) => [`t${i}`, { label: team.name, color: teamChartColor(team.farbe) }]))
    return (
        <div className="bg-white/10 rounded-xl p-3">
            <h3 className="font-bold text-sm mb-2">Fish per Ship per Year</h3>
            <ChartContainer config={config} className="aspect-auto h-[180px] w-full">
                <LineChart data={fishPerShipData} margin={CHART_MARGIN}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis dataKey="runde" tick={AXIS_TICK} />
                    <YAxis tick={AXIS_TICK} />
                    <ChartTooltip content={<ChartTooltipContent labelFormatter={roundFromPayload} valueFormatter={v => `${v}\u00a0fish/ship`} />} />
                    <Legend wrapperStyle={LEGEND_STYLE} formatter={legendText} />
                    {gameState.teams.map((team, i) => shown(i) && (
                        <Line key={i} type="monotone" dataKey={`t${i}`} name={team.name} stroke={`var(--color-t${i})`} strokeWidth={2} dot={false} />
                    ))}
                </LineChart>
            </ChartContainer>
        </div>
    )
}

