import { CircleCheck, TriangleAlert, WifiOff } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { cn } from '@/lib/utils'

// Connection notices as an Alert (not a toast): role="status", aria-live
// polite. kind 'lost' stays while the socket is disconnected; 'ok' / 'warn'
// are the one-off notices of App.jsx (rejoined / rejoin failed).
const STYLE = {
    lost: { Icon: WifiOff, cls: 'bg-orange-950/95 border-orange-400/50 text-orange-100' },
    warn: { Icon: TriangleAlert, cls: 'bg-orange-700 border-orange-500 text-white' },
    ok:   { Icon: CircleCheck, cls: 'bg-green-700 border-green-500 text-white' },
}

export default function ConnectionAlert({ kind, title, children, className }) {
    const { Icon, cls } = STYLE[kind]
    return (
        <Alert role="status" aria-live="polite" className={cn('shadow-lg', cls, className)}>
            <Icon aria-hidden="true" />
            <AlertTitle className="font-semibold">{title}</AlertTitle>
            {children && <AlertDescription className="text-current/90">{children}</AlertDescription>}
        </Alert>
    )
}
