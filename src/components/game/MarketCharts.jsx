import { BarChart, Bar, Cell, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { teamHex } from '../../game/teamColors'
import { CHART_MARGIN, GRID_STROKE, AXIS_TICK, TOOLTIP_STYLE, roundLabel } from './chartTheme'

// Ship Market Price History (market price per round from verlauf)
export function PriceHistoryChart({ verlauf }) {
    const priceData = verlauf
        .filter(v => v.marketShipPrice != null)
        .map(v => ({ runde: v.runde, Price: v.marketShipPrice }))
    return (
        <div className="bg-white/10 rounded-xl p-3">
            <h3 className="font-bold text-sm mb-2">Ship Market Price History</h3>
            <ResponsiveContainer width="100%" height={190}>
                <LineChart data={priceData} margin={CHART_MARGIN}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis dataKey="runde" tick={AXIS_TICK} />
                    <YAxis tick={AXIS_TICK} domain={['auto', 'auto']} tickFormatter={v => `${v}\u00a0€`} />
                    <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        formatter={v => [`${v.toLocaleString()}\u00a0€`, 'Market Price']}
                        labelFormatter={roundLabel}
                    />
                    <Line type="monotone" dataKey="Price" stroke="#f59e0b" strokeWidth={2} dot={false} />
                </LineChart>
            </ResponsiveContainer>
        </div>
    )
}

// Fleet value by team — visual complement to the Fleet Overview table
export function FleetValueChart({ teams, marketShipPrice }) {
    const fleetValueData = teams.map(team => ({
        name: team.name,
        farbe: team.farbe,
        value: team.fleet * marketShipPrice,
    }))
    return (
        <div className="bg-white/10 rounded-xl p-3">
            <h3 className="font-bold text-sm mb-2">Fleet Value by Team</h3>
            <ResponsiveContainer width="100%" height={190}>
                <BarChart data={fleetValueData} margin={CHART_MARGIN}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis dataKey="name" tick={AXIS_TICK} interval={0} angle={-20} textAnchor="end" height={40} />
                    <YAxis tick={AXIS_TICK} tickFormatter={v => `${v.toLocaleString()}\u00a0€`} />
                    <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        formatter={v => [`${v.toLocaleString()}\u00a0€`, 'Fleet Value']}
                    />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                        {fleetValueData.map((entry, i) => (
                            <Cell key={i} fill={teamHex(entry.farbe)} />
                        ))}
                    </Bar>
                </BarChart>
            </ResponsiveContainer>
        </div>
    )
}
