import { useRef, useState } from 'react'
import { Info } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

// Small (i) button with an explanation. Opens on hover and keyboard focus
// (Radix default) and toggles on tap/click, because Radix tooltips never open
// on touch by themselves. 44 px touch target on phones (max-sm).
// `label` names the setting, so the button reads "About: Teams".
// Own TooltipProvider: a global one in main.jsx would put Radix tooltip into
// the entry chunk (the start page has no tooltips).
export default function InfoTip({ label, children, side = 'top' }) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef(null)
  return (
    <TooltipProvider delayDuration={300}>
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger asChild>
        <button
          ref={triggerRef}
          type="button"
          aria-label={`About: ${label}`}
          // preventDefault skips Radix' own close-on-press, so a tap toggles
          onPointerDown={e => e.preventDefault()}
          onClick={e => { e.preventDefault(); setOpen(o => !o) }}
          className="inline-flex items-center justify-center size-6 max-sm:size-11 max-sm:-my-3 -mx-1 rounded-full text-muted-foreground hover:text-white focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 transition-colors"
        >
          <Info className="size-3.5" aria-hidden="true" />
        </button>
      </TooltipTrigger>
      <TooltipContent
        side={side} sideOffset={4} className="max-w-64 text-left leading-relaxed"
        // a press on the trigger itself is not "outside": the click toggles
        onPointerDownOutside={e => { if (triggerRef.current?.contains(e.target)) e.preventDefault() }}
      >
        {children}
      </TooltipContent>
    </Tooltip>
    </TooltipProvider>
  )
}
