import { LineChart, Line, XAxis, YAxis, CartesianGrid } from 'recharts'
import { GAME_CONFIG } from '../game/fishLogic'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { roundFromPayload, TICK_KEEP, niceTicks, axisNumber } from './game/chartTheme'
import NoData from './NoData'

// Fish stock line in teal (not a team colour)
const CONFIG = { fischbestand: { label: 'Fish Stock', color: '#14b8a6' } }

// hidden: 'Original' information mode, the stock history is not sent to the teams
function FishGraph({ verlauf, maxFisch, hidden = false }) {
  const yMax = maxFisch || GAME_CONFIG.maxFischbestand
  const y = niceTicks([], { min: 0, max: yMax })
  if (hidden) return (
    <div className="w-full h-full bg-white/10 rounded-xl p-3 text-white flex flex-col">
      <div className="flex-none text-sm font-bold mb-1">Fish Stock History</div>
      <div className="flex-1 flex items-center justify-center text-blue-200 text-sm text-center px-4">
        Hidden – the real stock is revealed at the end of the game
      </div>
    </div>
  )
  if (verlauf.length === 0) return (
    <div className="w-full h-full bg-white/10 rounded-xl p-3 text-white flex flex-col">
      <div className="flex-none text-sm font-bold mb-1">Fish Stock History</div>
      <NoData className="flex-1">No data yet – complete the first round</NoData>
    </div>
  )

  return (
    <div className="w-full h-full bg-white/10 rounded-xl p-3 text-white flex flex-col">
      <div className="flex-none text-sm font-bold mb-1">Fish Stock History</div>
      <div className="flex-1 min-h-0">
        <ChartContainer config={CONFIG} className={`aspect-auto h-full w-full ${TICK_KEEP}`}>
          <LineChart data={verlauf} margin={{ top: 5, right: 15, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
            <XAxis
              dataKey="runde"
              stroke="rgba(255,255,255,0.5)"
              tick={{ fontSize: 10, fill: '#dbeafe' }}
            />
            <YAxis
              stroke="rgba(255,255,255,0.5)"
              domain={y.domain}
              ticks={y.ticks}
              width="auto"
              tick={{ fontSize: 10, fill: '#dbeafe' }}
              tickFormatter={axisNumber}
            />
            <ChartTooltip content={<ChartTooltipContent labelFormatter={roundFromPayload} valueFormatter={v => `${v.toLocaleString()}\u00a0fish`} />} />
            <Line
              type="monotone"
              dataKey="fischbestand"
              stroke="var(--color-fischbestand)"
              strokeWidth={2}
              dot={false}
              name="Fish Stock"
            />
          </LineChart>
        </ChartContainer>
      </div>
    </div>
  )
}

export default FishGraph
