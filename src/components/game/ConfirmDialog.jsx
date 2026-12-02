import { AlertDialog as AlertDialogPrimitive } from 'radix-ui'
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogDescription,
    AlertDialogFooter, AlertDialogOverlay, AlertDialogPortal, AlertDialogTitle,
} from '@/components/ui/alert-dialog'

// In-app confirmation dialog (instead of window.confirm): message, Cancel and
// a confirm button. shadcn AlertDialog (Radix): focus trap, focus starts on
// Cancel, Escape cancels; as before, a click on the backdrop cancels too.
// Rendered by the parent only while it is open (same API as before).
// The content is composed here instead of using AlertDialogContent: Radix'
// AlertDialog overrides onPointerDownOutside, so the backdrop click is
// handled on the overlay itself.
export default function ConfirmDialog({ message, confirmLabel, onConfirm, onCancel, danger = false }) {
    return (
        <AlertDialog open onOpenChange={open => { if (!open) onCancel() }}>
            <AlertDialogPortal>
            <AlertDialogOverlay className="bg-black/70" onClick={onCancel} />
            <AlertDialogPrimitive.Content
                data-slot="alert-dialog-content"
                className="fixed top-1/2 left-1/2 z-50 grid w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl bg-blue-900 p-5 text-white ring-1 ring-blue-700 shadow-2xl outline-none duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
            >
                <AlertDialogTitle className="text-sm font-normal text-white leading-relaxed">{message}</AlertDialogTitle>
                <AlertDialogDescription className="sr-only">
                    {danger ? 'This cannot be undone.' : 'Confirm or cancel.'}
                </AlertDialogDescription>
                <AlertDialogFooter className="bg-transparent border-0 -mx-0 -mb-0 p-0 flex-row justify-end">
                    <AlertDialogCancel className="max-sm:min-h-11 h-9 px-4 rounded-lg text-sm bg-white/10! hover:bg-white/20! border-0 text-blue-100 hover:text-white">
                        Cancel
                    </AlertDialogCancel>
                    <AlertDialogAction
                        // the parent closes the dialog (it unmounts it); no second onCancel
                        onClick={e => { e.preventDefault(); onConfirm() }}
                        className={`max-sm:min-h-11 h-9 px-4 rounded-lg text-sm font-bold text-white ${danger ? 'bg-bad-fill hover:bg-red-800' : 'bg-orange-700 hover:bg-orange-800'}`}
                    >
                        {confirmLabel}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogPrimitive.Content>
            </AlertDialogPortal>
        </AlertDialog>
    )
}
