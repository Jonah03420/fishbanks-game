import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area'

// Small tables (Fleet Overview, zone statistics, auction history, end-screen
// ranking): a shadcn Table inside a Radix ScrollArea that scrolls sideways
// inside its card on narrow screens, so the page itself never overflows.
// Bottom padding: the horizontal scrollbar sits below the last row, not on it.
export default function TableScroll({ children, className = '' }) {
    return (
        <ScrollArea type="auto" className={`w-full pb-2.5 ${className}`}>
            {children}
            <ScrollBar orientation="horizontal" />
        </ScrollArea>
    )
}
