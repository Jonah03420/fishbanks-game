import { AlertDialog as AlertDialogPrimitive } from 'radix-ui'
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogDescription,
    AlertDialogFooter, AlertDialogOverlay, AlertDialogPortal, AlertDialogTitle,
} from '@/components/ui/alert-dialog'

// In-app confirmation dialog (instead of window.confirm): message, Cancel and
// a confirm button. shadcn AlertDialog (Radix): focus trap, focus starts on
// Cancel (Radix' AlertDialog default), Escape cancels; as before, a click on
// the backdrop cancels too. Rendered by the parent only while it is open.
// The content is composed here instead of using AlertDialogContent: Radix'
// AlertDialog overrides onPointerDownOutside, so the backdrop click is
// handled on the overlay itself.
// Look: opaque card surface (no glass / backdrop blur), clear border and
// shadow; Cancel is the neutral outline button, the confirming action uses
// the destructive fill (red-700, white text 6.5:1).
export default function ConfirmDialog({ message, confirmLabel, onConfirm, onCancel, danger = false }) {
    return (
        <AlertDialog open onOpenChange={open => { if (!open) onCancel() }}>
            <AlertDialogPortal>
            <AlertDialogOverlay className="bg-black/70 supports-backdrop-filter:backdrop-blur-none" onClick={onCancel} />
            <AlertDialogPrimitive.Content
                data-slot="alert-dialog-content"
                className="fixed top-1/2 left-1/2 z-50 grid w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl border border-white/25 bg-card p-5 text-card-foreground shadow-2xl shadow-black/60 outline-none duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
            >
                <AlertDialogTitle className="text-sm font-normal text-white leading-relaxed">{message}</AlertDialogTitle>
                <AlertDialogDescription className="sr-only">
                    {danger ? 'This cannot be undone.' : 'Confirm or cancel.'}
                </AlertDialogDescription>
                <AlertDialogFooter className="bg-transparent border-0 -mx-0 -mb-0 p-0 flex-row justify-end">
                    <AlertDialogCancel variant="outline" className="max-sm:min-h-11 h-9 px-4 rounded-lg text-sm border-white/30 bg-transparent! text-white hover:bg-white/10! hover:text-white">
                        Cancel
                    </AlertDialogCancel>
                    <AlertDialogAction
                        variant="destructive"
                        // the parent closes the dialog (it unmounts it); no second onCancel
                        onClick={e => { e.preventDefault(); onConfirm() }}
                        className="max-sm:min-h-11 h-9 px-4 rounded-lg text-sm font-bold bg-bad-fill! text-white hover:bg-red-800! focus-visible:ring-red-300/60"
                    >
                        {confirmLabel}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogPrimitive.Content>
            </AlertDialogPortal>
        </AlertDialog>
    )
}
