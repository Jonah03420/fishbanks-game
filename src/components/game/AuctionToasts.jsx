import { IconAlertTriangle, IconGavel, IconTag } from '../icons'

// Auction notification toasts (top right). Toast state: useGameSocket.
export default function AuctionToasts({ auctionToasts, dismissToast }) {
    if (auctionToasts.length === 0) return null
    return (
        <div className="fixed top-4 right-4 left-4 sm:left-auto z-[60] flex flex-col gap-2 items-end pointer-events-none">
            {auctionToasts.map(toast => {
                const ToastIcon = toast.type === 'outbid' ? IconAlertTriangle : toast.type === 'bid' ? IconGavel : IconTag
                return (
                    <div
                        key={toast.id}
                        className={`relative overflow-hidden flex items-center gap-2 pl-3 pr-2 py-2 rounded-xl shadow-xl border text-sm font-medium max-w-xs pointer-events-auto
                            ${toast.exiting ? 'animate-fade-out' : 'animate-fade-in'}
                            ${toast.type === 'outbid'
                                ? 'bg-red-900/90 border-red-500/50 text-red-100'
                                : toast.type === 'bid'
                                ? 'bg-blue-800/90 border-blue-400/50 text-blue-100'
                                : 'bg-green-900/90 border-green-500/50 text-green-100'
                            }`}
                    >
                        <ToastIcon />
                        <span className="flex-1">{toast.msg}</span>
                        <button
                            onClick={() => dismissToast(toast.id)}
                            aria-label="Dismiss notification"
                            className="shrink-0 flex items-center justify-center rounded-lg text-current hover:bg-white/15 transition-colors min-w-8 min-h-8 max-sm:min-w-11 max-sm:min-h-11 leading-none text-lg"
                        >
                            ×
                        </button>
                        {!toast.exiting && (
                            <div className="absolute bottom-0 left-0 h-0.5 bg-current/40 toast-progress-bar" />
                        )}
                    </div>
                )
            })}
        </div>
    )
}
