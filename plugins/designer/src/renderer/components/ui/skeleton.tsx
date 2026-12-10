// Ported from pmndre/pine @ 097a20a7fb20d004dc1c6c761caf700fa3ecec3f: desktop/src/components/ui/skeleton.tsx
// Copyright (c) 2026 Paul Henschel. MIT License; full notice in LICENSE-PINE at the package root.
// Maestro changes: none (no Base UI primitive in this file)
import { cn } from "cn"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("animate-pulse rounded-md bg-muted", className)}
      {...props}
    />
  )
}

export { Skeleton }
