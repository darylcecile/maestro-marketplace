// Ported from pmndre/pine @ 097a20a7fb20d004dc1c6c761caf700fa3ecec3f: desktop/src/components/ui/resizable.tsx
// Copyright (c) 2026 Paul Henschel. MIT License; full notice in LICENSE-PINE at the package root.
// Maestro changes: react-resizable-panels replaced with UISDK Resizable; keeps the v4 API Pine uses (pixel numbers, panelRef.resize, onLayoutChanged)
import * as React from "react"
import {
  createResizableController,
  Resizable,
  ResizableHandle as ResizableHandlePrimitive,
  ResizablePanel as ResizablePanelPrimitive,
} from "@ui-sdk/react/resizable"
import { cn } from "cn"

type Size = number | `${number}%` | `${number}px` | `${number}rem`
type Controller = ReturnType<typeof createResizableController>

/** react-resizable-panels v4 reads bare numbers as pixels; UISDK reads them as percent. */
const px = (size: Size | undefined) => (typeof size === "number" ? (`${size}px` as const) : size)

export interface PanelImperativeHandle {
  resize(size: Size): void
}

const GroupContext = React.createContext<Controller | null>(null)

function panelIds(children: React.ReactNode): string[] {
  const ids: string[] = []
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement<{ id?: string; children?: React.ReactNode }>(child)) return
    if (child.type === React.Fragment) ids.push(...panelIds(child.props.children))
    else if (child.type === ResizablePanel && child.props.id) ids.push(child.props.id)
  })
  return ids
}

function ResizablePanelGroup({
  className,
  orientation = "horizontal",
  onLayoutChanged,
  children,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  orientation?: "horizontal" | "vertical"
  children?: React.ReactNode
  onLayoutChanged?: (layout: Record<string, number>, meta: { isUserInteraction: boolean }) => void
}) {
  const [controller] = React.useState(createResizableController)
  const ids = panelIds(children)
  const toMap = (layout: number[]) => Object.fromEntries(ids.map((id, i) => [id, layout[i]]).filter(([, v]) => typeof v === "number"))
  return (
    <GroupContext.Provider value={controller}>
      <Resizable
        data-slot="resizable-panel-group"
        controller={controller}
        orientation={orientation}
        aria-orientation={orientation}
        onLayoutCommit={(layout: number[], details: { reason?: string }) =>
          onLayoutChanged?.(toMap(layout), { isUserInteraction: details?.reason !== "imperative" })
        }
        className={(state: { dragging: boolean }) =>
          cn(
            "flex h-full w-full aria-[orientation=vertical]:flex-col",
            className,
            // Pine blocks iframe pointer capture while a separator drags.
            state.dragging && "[&_iframe]:pointer-events-none"
          )
        }
        {...(props as object)}
      >
        {children}
      </Resizable>
    </GroupContext.Provider>
  )
}

function ResizablePanel({
  id,
  defaultSize,
  minSize,
  maxSize,
  panelRef,
  groupResizeBehavior: _groupResizeBehavior,
  ...props
}: Omit<React.ComponentProps<typeof ResizablePanelPrimitive>, "id"> & {
  id: string
  defaultSize?: Size
  minSize?: Size
  maxSize?: Size
  panelRef?: React.Ref<PanelImperativeHandle>
  /** UISDK keeps pixel-sized panels at their pixel size as the group resizes. */
  groupResizeBehavior?: "preserve-pixel-size" | "preserve-relative-size"
}) {
  const controller = React.useContext(GroupContext)
  React.useImperativeHandle(panelRef, () => ({ resize: (size: Size) => void controller?.resize(id, px(size)!) }), [controller, id])
  return (
    <ResizablePanelPrimitive
      data-slot="resizable-panel"
      id={id}
      defaultSize={px(defaultSize)}
      minSize={px(minSize)}
      maxSize={px(maxSize)}
      {...(props as object)}
    />
  )
}

function ResizableHandle({
  withHandle,
  disableDoubleClick: _disableDoubleClick,
  className,
  ...props
}: React.ComponentProps<typeof ResizableHandlePrimitive> & {
  withHandle?: boolean
  /** UISDK only collapses collapsible panels on double-click; Pine's panels are not collapsible. */
  disableDoubleClick?: boolean
}) {
  return (
    <ResizableHandlePrimitive
      data-slot="resizable-handle"
      className={cn(
        "relative flex w-px items-center justify-center bg-border ring-offset-background after:absolute after:inset-y-0 after:left-1/2 after:w-1 after:-translate-x-1/2 focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-hidden aria-[orientation=horizontal]:h-px aria-[orientation=horizontal]:w-full aria-[orientation=horizontal]:after:left-0 aria-[orientation=horizontal]:after:h-1 aria-[orientation=horizontal]:after:w-full aria-[orientation=horizontal]:after:translate-x-0 aria-[orientation=horizontal]:after:-translate-y-1/2 [&[aria-orientation=horizontal]>div]:rotate-90",
        className
      )}
      {...props}
    >
      {withHandle && <div className="z-10 flex h-6 w-1 shrink-0 rounded-lg bg-border" />}
    </ResizableHandlePrimitive>
  )
}

export { ResizableHandle, ResizablePanel, ResizablePanelGroup }
