// Ported from pmndre/pine @ 097a20a7fb20d004dc1c6c761caf700fa3ecec3f: desktop/src/components/ui/spinner.tsx
// Copyright (c) 2026 Paul Henschel. MIT License; full notice in LICENSE-PINE at the package root.
// Maestro changes: none (no Base UI primitive in this file)
import { cn } from "cn"
import { Loader2Icon } from "lucide-react"

function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  return (
    <Loader2Icon data-slot="spinner" role="status" aria-label="Loading" className={cn("size-4 animate-spin", className)} {...props} />
  )
}

export { Spinner }
