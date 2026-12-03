import { BarChart, Bar, Cell, LineChart, Line, XAxis, YAxis, CartesianGrid } from 'recharts'
import { teamChartColor } from '../../game/teamColors'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { CHART_MARGIN, GRID_STROKE, AXIS_TICK, roundFromPayload, eur, niceTicks, axisEur } from './chartTheme'

const PRICE_CONFIG = { Price: { label: 'Market Price', color: '#f59e0b' } }
const FLEET_CONFIG = { value: { label: 'Fleet Value' } }

// Ship Market Price History (market price per round from verlauf)
export function PriceHistoryChart({ verlauf }) {
    const priceData = verlauf
        .filter(v => v.marketShipPrice != null)
        .map(v => ({ runde: v.runde, Price: v.marketShipPrice }))
    const y = niceTicks(priceData.map(d => d.Price), { zero: false })
    return (
        <div className="bg-white/10 rounded-xl p-3">
            <h3 className="font-bold text-sm mb-2">Ship Market Price History</h3>
            <ChartContainer config={PRICE_CONFIG} className="aspect-auto h-[190px] w-full">
                <LineChart data={priceData} margin={CHART_MARGIN}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis dataKey="runde" tick={AXIS_TICK} />
                    <YAxis tick={AXIS_TICK} domain={y.domain} ticks={y.ticks} tickFormatter={axisEur} width="auto" />
                    <ChartTooltip content={<ChartTooltipContent labelFormatter={roundFromPayload} valueFormatter={eur} />} />
                    <Line type="monotone" dataKey="Price" stroke="var(--color-Price)" strokeWidth={2} dot={false} />
                </LineChart>
            </ChartContainer>
        </div>
    )
}

// Fleet value by team — visual complement to the Fleet Overview table; bars in
// the team colours (--chart-1..6)
export function FleetValueChart({ teams, marketShipPrice }) {
    const fleetValueData = teams.map(team => ({
        name: team.name,
        fill: teamChartColor(team.farbe),
        value: team.fleet * marketShipPrice,
    }))
    const y = niceTicks(fleetValueData.map(d => d.value))
    return (
        <div className="bg-white/10 rounded-xl p-3">
            <h3 className="font-bold text-sm mb-2">Fleet Value by Team</h3>
            <ChartContainer config={FLEET_CONFIG} className="aspect-auto h-[190px] w-full">
                <BarChart data={fleetValueData} margin={CHART_MARGIN}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis dataKey="name" tick={AXIS_TICK} interval={0} angle={-20} textAnchor="end" height={40} />
                    <YAxis tick={AXIS_TICK} domain={y.domain} ticks={y.ticks} tickFormatter={axisEur} width="auto" />
                    <ChartTooltip content={<ChartTooltipContent valueFormatter={eur} />} />
                    <Bar dataKey="value" name="Fleet Value" radius={[4, 4, 0, 0]}>
                        {fleetValueData.map((entry, i) => (
                            <Cell key={i} fill={entry.fill} />
                        ))}
                    </Bar>
                </BarChart>
            </ChartContainer>
        </div>
    )
}
