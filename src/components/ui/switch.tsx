"use client"

import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { cn } from "@/lib/utils"

// Braun-style rocker: a recessed track that turns orange with an "I" mark when on,
// and a raised white knob.
function Switch({
  className,
  size = "default",
  ...props
}: SwitchPrimitive.Root.Props & {
  size?: "sm" | "default"
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        "peer group/switch relative inline-flex shrink-0 items-center rounded-full p-[3px] transition-colors duration-200 outline-none well after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:ring-3 focus-visible:ring-ring/40 data-[size=default]:h-7 data-[size=default]:w-[52px] data-[size=sm]:h-5 data-[size=sm]:w-9 data-checked:bg-primary data-unchecked:bg-muted data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className
      )}
      {...props}
    >
      <span aria-hidden className="pointer-events-none absolute left-[13px] h-2.5 w-[2px] rounded-full bg-primary-foreground/90 opacity-0 transition-opacity group-data-checked/switch:opacity-100 group-data-[size=sm]/switch:left-[9px] group-data-[size=sm]/switch:h-2" />
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="knob pointer-events-none block rounded-full bg-card transition-transform duration-200 ease-out group-data-[size=default]/switch:size-[22px] group-data-[size=sm]/switch:size-3.5 group-data-[size=default]/switch:data-checked:translate-x-6 group-data-[size=sm]/switch:data-checked:translate-x-4 data-unchecked:translate-x-0"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
