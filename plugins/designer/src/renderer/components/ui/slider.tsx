
import type * as React from "react"
import { Slider as SliderRoot, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "@ui-sdk/react/slider"
import { cn } from "cn"

function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  orientation = "horizontal",
  onValueCommitted,
  onValueCommit,
  ...props
}: React.ComponentProps<typeof SliderRoot> & {
  /** Base UI's name for UISDK's `onValueCommit`, as Pine's controls call it. */
  onValueCommitted?: (value: number | number[]) => void
}) {
  const _values = Array.isArray(value)
    ? value
    : Array.isArray(defaultValue)
      ? defaultValue
      : typeof (value ?? defaultValue) === "number"
        ? [value ?? defaultValue]
        : [min, max]
  const axis = { "data-horizontal": orientation === "horizontal" ? "" : undefined, "data-vertical": orientation === "vertical" ? "" : undefined }

  return (
    <SliderRoot
      className={cn("data-horizontal:w-full data-vertical:h-full", className)}
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      orientation={orientation}
      onValueCommit={(value, details) => {
        onValueCommit?.(value, details)
        onValueCommitted?.(value)
      }}
      {...axis}
      {...props}
    >
      <SliderControl {...axis} className="relative flex w-full touch-none items-center select-none data-disabled:opacity-50 data-vertical:h-full data-vertical:min-h-40 data-vertical:w-auto data-vertical:flex-col">
        <SliderTrack
          data-slot="slider-track"
          {...axis}
          className="relative grow overflow-hidden rounded-full bg-muted select-none data-horizontal:h-1 data-horizontal:w-full data-vertical:h-full data-vertical:w-1"
        >
          <SliderIndicator data-slot="slider-range" {...axis} className="bg-primary select-none data-horizontal:h-full data-vertical:w-full" />
        </SliderTrack>
        {Array.from({ length: _values.length }, (_, index) => (
          <SliderThumb
            data-slot="slider-thumb"
            key={index}
            index={index}
            className="relative block size-3 shrink-0 rounded-full border border-ring bg-white ring-ring/40 transition-[color,box-shadow] select-none after:absolute after:-inset-2 hover:ring-3 focus-visible:ring-2 focus-visible:outline-hidden active:ring-3 disabled:pointer-events-none disabled:opacity-50"
          />
        ))}
      </SliderControl>
    </SliderRoot>
  )
}

export { Slider }
