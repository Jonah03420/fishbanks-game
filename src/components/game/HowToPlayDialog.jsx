import { useEffect, useState } from 'react'
import { Anchor, ArrowLeftRight, CircleCheck, Handshake, Trophy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Carousel, CarouselContent, CarouselItem } from '@/components/ui/carousel'

// Five short steps (at most two sentences each); terms as on the game screen
const STEPS = [
    {
        Icon: Trophy, title: 'Goal: the highest net worth',
        text: 'Net worth is your balance plus the market value of your fleet. All teams fish from one shared fish stock, so overfishing hurts everyone.',
    },
    {
        Icon: Anchor, title: 'Send your ships out',
        text: 'Each round, split your fleet between Harbor, Coastal and Deep Sea. Deep Sea catches the most but costs the most to run; ships in the Harbor catch nothing.',
    },
    {
        Icon: ArrowLeftRight, title: 'Buy and sell ships',
        text: 'On the Market tab, auction ships to other teams or trade one at once with Emergency Buy and Distress Sale. Ships from Order New Ships on the Dashboard arrive next round.',
    },
    {
        Icon: CircleCheck, title: 'Confirm the round',
        text: 'Once every ship is allocated, press Confirm Round. When all teams have confirmed, the round is evaluated and you see what happened.',
    },
    {
        Icon: Handshake, title: 'Talk to the other teams',
        text: 'Cooperation is allowed – talk to the other teams and agree on rules.',
    },
]

// First-time "How to play" (shadcn Dialog + Carousel). Opened by GamePage at
// the first game start of this browser and by the "?" button in the header.
export default function HowToPlayDialog({ open, onOpenChange }) {
    const [api, setApi] = useState(null)
    const [index, setIndex] = useState(0)
    useEffect(() => {
        if (!api) return
        const onSelect = () => setIndex(api.selectedScrollSnap())
        onSelect()
        api.on('select', onSelect)
        api.on('reInit', onSelect)
        return () => { api.off('select', onSelect); api.off('reInit', onSelect) }
    }, [api])
    const last = index === STEPS.length - 1

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                // every reopen starts at step 1 (the content unmounts when closed)
                onOpenAutoFocus={() => setIndex(0)}
                className="sm:max-w-md! bg-card! border border-white/20 shadow-2xl shadow-black/60 p-5 gap-4 text-white [&_[data-slot=dialog-close]]:max-sm:size-11"
            >
                <div>
                    <DialogTitle className="text-lg font-bold">How to play</DialogTitle>
                    <DialogDescription className="text-muted-foreground text-xs">
                        Step {index + 1} of {STEPS.length}
                    </DialogDescription>
                </div>
                <Carousel setApi={setApi} aria-label="How to play" className="min-w-0">
                    <CarouselContent>
                        {STEPS.map(({ Icon, title, text }, i) => (
                            <CarouselItem key={title} aria-label={`Step ${i + 1} of ${STEPS.length}`}>
                                <div className="flex flex-col items-center text-center gap-3 px-2 py-2">
                                    <div className="size-12 rounded-full bg-cyan-500/20 text-cyan-300 flex items-center justify-center">
                                        <Icon className="size-6" aria-hidden="true" />
                                    </div>
                                    <h3 className="font-bold text-base">{title}</h3>
                                    <p className="text-blue-100 text-sm leading-relaxed">{text}</p>
                                </div>
                            </CarouselItem>
                        ))}
                    </CarouselContent>
                </Carousel>
                <div className="flex justify-center gap-1.5" aria-hidden="true">
                    {STEPS.map((s, i) => (
                        <span key={s.title} className={`h-1.5 rounded-full transition-all ${i === index ? 'w-5 bg-cyan-300' : 'w-1.5 bg-white/30'}`} />
                    ))}
                </div>
                <div className="flex justify-between gap-2">
                    <Button
                        variant="outline"
                        onClick={() => api?.scrollPrev()}
                        disabled={index === 0}
                        className="max-sm:min-h-11 border-white/30 bg-transparent! text-white hover:bg-white/10! hover:text-white"
                    >
                        Back
                    </Button>
                    <Button
                        onClick={() => (last ? onOpenChange(false) : api?.scrollNext())}
                        className="max-sm:min-h-11 bg-primary hover:bg-teal-800 text-white font-bold"
                    >
                        {last ? 'Start playing' : 'Next'}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}
