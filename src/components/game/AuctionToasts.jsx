import { Toaster } from '@/components/ui/sonner'
import { useMediaQuery } from '../../hooks/useMediaQuery'

// Toaster for the auction notifications (shadcn Sonner, dark theme vars).
// Top right on desktop; on phones Sonner spans the top edge, so the sticky
// "Confirm Round" bar at the bottom stays free. Sonner's list is an
// aria-live="polite" region. Close button from sm (on phones: swipe away;
// its 20 px button would be below the 44 px touch size).
// The toasts themselves: showAuctionToast (auctionToast.jsx).
export default function AuctionToasts() {
    const wide = useMediaQuery('(min-width: 640px)', false)
    return (
        <Toaster
            position="top-right"
            closeButton={wide}
            visibleToasts={4}
            offset={16}
            mobileOffset={12}
            toastOptions={{ classNames: { toast: 'text-sm font-medium shadow-xl' } }}
        />
    )
}
