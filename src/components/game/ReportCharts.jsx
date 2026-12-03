import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Legend } from 'recharts'
import { rsKey } from '../../game/rules'
import { teamChartColor } from '../../game/teamColors'
import TeamDot from '../TeamDot'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { CHART_MARGIN, GRID_STROKE, AXIS_TICK, LEGEND_STYLE, legendText, roundFromPayload, eur, niceTicks, axisNumber } from './chartTheme'

// Revenue / costs / profit are not team series: they keep their own colours
// (keys with spaces can't be CSS variables, so the bars use the hex values)
const INCOME_CONFIG = {
    Revenue: { label: 'Revenue', color: '#22c55e' },
    OpCosts: { label: 'Op Costs', color: '#ef4444' },
    NetProfit: { label: 'Net Profit', color: '#3b82f6' },
}

// Income & Expenses per Year of the team chosen in the Reports tab (team
// chooser above it, ReportsTab.jsx). selected = 'all': the net profit
// (revenue − op costs) of every visible team per year, one bar per team in
// its team colour. slots: teams whose data is visible.
export function IncomeChart({ gameState, selected, slots }) {
    if (selected === 'all') return <NetProfitAllChart gameState={gameState} slots={slots} />
    const incomeData = gameState.verlauf.map(v => {
        const rs = v[rsKey(selected)]
        return {
            runde: v.runde,
            Revenue: rs?.fishRevenue ?? 0,
            'Op Costs': rs?.opCosts ?? 0,
            'Net Profit': (rs?.fishRevenue ?? 0) - (rs?.opCosts ?? 0),
        }
    })
    const team = gameState.teams[selected]
    const y = niceTicks(incomeData.flatMap(d => [d.Revenue, d['Op Costs'], d['Net Profit']]))
    return (
        <div className="bg-white/10 rounded-xl p-3">
            <h3 className="font-bold text-sm mb-2 flex items-center gap-1.5">
                Income & Expenses per Year
                {team && <span className="font-normal text-blue-200 inline-flex items-center gap-1">· <TeamDot farbe={team.farbe} />{team.name}</span>}
            </h3>
            <ChartContainer config={INCOME_CONFIG} className="aspect-auto h-[200px] w-full">
                <BarChart data={incomeData} margin={CHART_MARGIN}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis dataKey="runde" tick={AXIS_TICK} />
                    <YAxis tick={AXIS_TICK} domain={y.domain} ticks={y.ticks} tickFormatter={axisNumber} width="auto" />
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

function NetProfitAllChart({ gameState, slots }) {
    const data = gameState.verlauf.map(v => {
        const entry = { runde: v.runde }
        slots.forEach(slot => {
            const rs = v[rsKey(slot)]
            if (rs) entry[`t${slot}`] = (rs.fishRevenue ?? 0) - (rs.opCosts ?? 0)
        })
        return entry
    })
    const config = Object.fromEntries(slots.map(slot => [`t${slot}`, { label: gameState.teams[slot].name, color: teamChartColor(gameState.teams[slot].farbe) }]))
    const y = niceTicks(data.flatMap(d => slots.map(slot => d[`t${slot}`])))
    return (
        <div className="bg-white/10 rounded-xl p-3">
            <h3 className="font-bold text-sm mb-2">Net Profit per Year <span className="font-normal text-blue-200">· all teams</span></h3>
            <ChartContainer config={config} className="aspect-auto h-[200px] w-full">
                <BarChart data={data} margin={CHART_MARGIN}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis dataKey="runde" tick={AXIS_TICK} />
                    <YAxis tick={AXIS_TICK} domain={y.domain} ticks={y.ticks} tickFormatter={axisNumber} width="auto" />
                    <ChartTooltip content={<ChartTooltipContent labelFormatter={roundFromPayload} valueFormatter={eur} />} />
                    <Legend wrapperStyle={LEGEND_STYLE} formatter={legendText} />
                    {slots.map(slot => (
                        <Bar key={slot} dataKey={`t${slot}`} name={gameState.teams[slot].name} fill={`var(--color-t${slot})`} radius={[2, 2, 0, 0]} />
                    ))}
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
    const y = niceTicks(fishPerShipData.flatMap(d => gameState.teams.map((_, i) => (shown(i) ? d[`t${i}`] : undefined))))
    return (
        <div className="bg-white/10 rounded-xl p-3">
            <h3 className="font-bold text-sm mb-2">Fish per Ship per Year</h3>
            <ChartContainer config={config} className="aspect-auto h-[180px] w-full">
                <LineChart data={fishPerShipData} margin={CHART_MARGIN}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis dataKey="runde" tick={AXIS_TICK} />
                    <YAxis tick={AXIS_TICK} domain={y.domain} ticks={y.ticks} tickFormatter={axisNumber} width="auto" />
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

