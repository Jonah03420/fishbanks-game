"use client"

import * as React from "react"
import { cn } from "cn"
import { Progress as ProgressPrimitive } from "radix-ui"

function Progress({
  className,
  value,
  max = 100,
  ...props
}) {
  // Local change: value (and max) are passed on to the Radix root, so the
  // progressbar exposes aria-valuenow / aria-valuemax to assistive tech
  const pct = max > 0 ? Math.min(100, Math.max(0, ((value || 0) / max) * 100)) : 0
  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      value={value}
      max={max}
      className={cn(
        "relative flex h-1 w-full items-center overflow-x-hidden rounded-full bg-muted",
        className
      )}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        // Local change: sized by width instead of translateX(-x%), so the
        // indicator never sticks out of the track (layout check: no clipped content)
        className="h-full bg-primary transition-all"
        style={{ width: `${pct}%` }}
      />
    </ProgressPrimitive.Root>
  )
}

export { Progress }
