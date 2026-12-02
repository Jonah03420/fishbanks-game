import { cn } from '@/lib/utils'

// Server connection indicator (start page, lobby). The labels are set by the
// caller ("Server online" / "Connected", ...); the browser checks wait for them.
export default function ConnectionStatus({ connected, online = 'Connected', offline = 'Connecting…', className }) {
  return (
    <div role="status" className={cn('flex items-center gap-1.5 text-xs shrink-0', connected ? 'text-good' : 'text-bad', className)}>
      <span aria-hidden="true" className={cn('size-2 rounded-full shrink-0', connected ? 'bg-green-500 server-online' : 'bg-red-400')} />
      {connected ? online : offline}
    </div>
  )
}
