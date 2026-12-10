// Ported from pmndre/pine @ 097a20a7fb20d004dc1c6c761caf700fa3ecec3f: desktop/src/components/ui/label.tsx
// Copyright (c) 2026 Paul Henschel. MIT License; full notice in LICENSE-PINE at the package root.
// Maestro changes: none (no Base UI primitive in this file)
import * as React from "react"
import { cn } from "cn"

function Label({ className, ...props }: React.ComponentProps<"label">) {
  return (
    <label
      data-slot="label"
      className={cn(
        "flex items-center gap-2 text-sm leading-none font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

export { Label }
