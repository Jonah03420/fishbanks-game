import { useEffect, useRef } from 'react'

// In-app confirmation dialog (instead of window.confirm): message, Cancel and
// a confirm button. Escape or a click on the backdrop cancels.
export default function ConfirmDialog({ message, confirmLabel, onConfirm, onCancel, danger = false }) {
    const cancelRef = useRef(null)
    useEffect(() => {
        cancelRef.current?.focus()
        function onKey(e) { if (e.key === 'Escape') onCancel() }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [onCancel])

    return (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" onClick={onCancel}>
            <div
                role="alertdialog"
                aria-modal="true"
                aria-label={message}
                className="bg-blue-900 border border-blue-700 rounded-xl p-5 max-w-sm w-full shadow-2xl"
                onClick={e => e.stopPropagation()}
            >
                <p className="text-sm text-white mb-4">{message}</p>
                <div className="flex justify-end gap-2">
                    <button
                        ref={cancelRef}
                        onClick={onCancel}
                        className="max-sm:min-h-11 px-4 py-2 rounded-lg text-sm bg-white/10 hover:bg-white/20 text-blue-100"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={onConfirm}
                        className={`max-sm:min-h-11 px-4 py-2 rounded-lg text-sm font-bold text-white ${danger ? 'bg-red-600 hover:bg-red-500' : 'bg-orange-700 hover:bg-orange-600'}`}
                    >
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    )
}
