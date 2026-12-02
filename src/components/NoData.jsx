import { ChartNoAxesColumn } from 'lucide-react'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from '@/components/ui/empty'

// Empty state (shadcn Empty) for tables, charts and lists without data yet
// (0 completed rounds, no auction sales): icon + the message
export default function NoData({ children, icon: Icon = ChartNoAxesColumn, className = '' }) {
    return (
        <Empty className={`gap-2 p-4 border border-white/10 ${className}`}>
            <EmptyHeader className="gap-1">
                <EmptyMedia variant="icon" className="mb-1 bg-white/10 text-blue-100">
                    <Icon aria-hidden="true" />
                </EmptyMedia>
                <EmptyDescription className="text-blue-200">{children}</EmptyDescription>
            </EmptyHeader>
        </Empty>
    )
}

// A chart card before the first completed round: its title and the empty state
export function ChartPlaceholder({ title }) {
    return (
        <div className="bg-white/10 rounded-xl p-3">
            <h3 className="font-bold text-sm mb-2">{title}</h3>
            <NoData>No data yet – complete the first round</NoData>
        </div>
    )
}
