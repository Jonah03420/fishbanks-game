import { IconCoastal, IconDeepSea, IconHarbor } from '../icons'
import { shipCount } from '../../game/listingFormat'
import { Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'

// Zone allocator: distribute the fleet over harbor / coastal / deep sea.
// State lives in useDecisionDraft.
export default function AllocationPanel({ draft, fleetSize }) {
    const { currentHarbor, currentCoastal, currentDeepSea, setCurrentHarbor, setCurrentCoastal, setCurrentDeepSea, totalAllocated, allAllocated } = draft
    return (
        <div className="bg-white/5 rounded-lg p-2.5">
            <div className="flex justify-between items-center mb-1.5">
                <span className="text-xs font-bold text-blue-200">Deploy {shipCount(fleetSize)}:</span>
                <span className={`text-xs font-bold ${allAllocated ? 'text-green-200' : 'text-yellow-300'}`}>
                    {totalAllocated} / {fleetSize}
                </span>
            </div>
            {[
                { label: 'Harbor',   icon: <IconHarbor />,   hint: '50\u00a0€/ship · no catch',    val: currentHarbor,  set: setCurrentHarbor },
                { label: 'Coastal',  icon: <IconCoastal />,  hint: '150\u00a0€/ship · max 15/ship', val: currentCoastal, set: setCurrentCoastal },
                { label: 'Deep Sea', icon: <IconDeepSea />,  hint: '250\u00a0€/ship · max 25/ship', val: currentDeepSea, set: setCurrentDeepSea },
            ].map(({ label, icon, hint, val, set }) => (
                <div key={label} className="flex flex-wrap items-center gap-1.5 max-sm:gap-y-0.5 mb-1 max-sm:mb-2 last:mb-0">
                    <div className="flex items-center gap-1 w-[72px] text-blue-200">
                        {icon}
                        <span className="text-xs">{label}</span>
                    </div>
                    {/* − count + as one group; 44 px touch targets on phones */}
                    <ButtonGroup aria-label={`${label} ships`} className="shrink-0">
                        <Button variant="secondary" onClick={() => set(Math.max(0, val - 1))} disabled={val === 0}
                            aria-label={`Fewer ships to ${label}`}
                            className="size-8 max-sm:size-11 p-0 rounded-full bg-white/15 hover:bg-white/25 text-white disabled:opacity-30">
                            <Minus aria-hidden="true" />
                        </Button>
                        <span aria-live="polite" className="w-8 max-sm:w-10 flex items-center justify-center font-bold text-sm bg-white/5 border-y border-white/10">{val}</span>
                        <Button variant="secondary" onClick={() => set(val + 1)} disabled={totalAllocated >= fleetSize}
                            aria-label={`More ships to ${label}`}
                            className="size-8 max-sm:size-11 p-0 rounded-full bg-white/15 hover:bg-white/25 text-white disabled:opacity-30">
                            <Plus aria-hidden="true" />
                        </Button>
                    </ButtonGroup>
                    <span className="text-xs text-blue-200 max-sm:basis-full max-sm:pl-0">{hint}</span>
                </div>
            ))}
        </div>
    )
}
