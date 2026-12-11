import { useEffect, useState } from 'react'
import {
  Action, Actions, List, Metadata, Section, Text,
  useHost, useSurfaceId, useSurfaceLifecycle, useSurfaceStatus,
  type ExtensionSurfaceLifecycle, type ListItem,
} from '@maestro/extensions'

const MAX_EVENTS = 20

interface LoggedEvent { id: number; event: ExtensionSurfaceLifecycle; at: string }

/** Host-confirmed status and lifecycle events for this named surface, plus state that outlives hiding. */
export function LifecycleDemo() {
  const host = useHost()
  const surfaceId = useSurfaceId()
  const status = useSurfaceStatus()
  const [count, setCount] = useState(0)
  const [events, setEvents] = useState<LoggedEvent[]>([])
  const [visiblePeriods, setVisiblePeriods] = useState(0)

  useSurfaceLifecycle(event => {
    // After `disposed` the React tree unmounts, so there is nothing left to show it in.
    if (event.type === 'disposed') return
    const at = new Date().toLocaleTimeString()
    setEvents(list => [{ id: (list[0]?.id ?? 0) + 1, event, at }, ...list].slice(0, MAX_EVENTS))
  })

  // An effect keyed on effective visibility. Its cleanup runs when the surface is hidden or covered,
  // and on disposal. Put visibility-bound work here, such as a live subscription; keep durable work elsewhere.
  const showing = status.visible && !status.covered
  useEffect(() => {
    if (showing) setVisiblePeriods(n => n + 1)
  }, [showing])

  return (
    <>
      <Section title="Status" description={`useSurfaceId() returns "${surfaceId}". useSurfaceStatus() updates when the host confirms a change.`}>
        <Metadata items={[
          { label: 'Placement', value: status.placement ?? 'Not shown', icon: 'layers' },
          { label: 'Mounted', value: status.mounted ? 'Yes' : 'No', tone: status.mounted ? 'good' : 'muted' },
          { label: 'Visible', value: status.visible ? 'Yes' : 'No', icon: status.visible ? 'eye' : 'eye-off', tone: status.visible ? 'good' : 'muted' },
          { label: 'Covered', value: status.covered ? 'Yes' : 'No', tone: status.covered ? 'warn' : 'muted' },
          { label: 'Visible periods', value: String(visiblePeriods) },
        ]} />
      </Section>

      <Section
        title="Retained state"
        description="Increment, then hide this surface or move it between the dock, expanded view and a window. The count stays because the React root belongs to the logical surface."
      >
        <Text text={`Count: ${count}`} variant="heading" />
        <Actions>
          <Action label="Increment" icon="plus" onAction={() => setCount(n => n + 1)} />
          <Action label="Hide" icon="eye-off" onAction={() => host.view.close(surfaceId)} />
          <Action label="Open Saved Notes" icon="file" onAction={() => host.view.open('notes')} />
        </Actions>
      </Section>

      <Section title="Events" description={`useSurfaceLifecycle() events, newest first. Shows the last ${MAX_EVENTS}.`}>
        <List
          label="Lifecycle events"
          density="compact"
          items={events.map(({ id, event, at }): ListItem => ({ id: String(id), label: event.type, description: describe(event), accessories: [{ type: 'text', text: at, tone: 'muted' }] }))}
          empty={<Text text="No events yet. Hide and reopen this surface to see some." tone="muted" />}
        />
      </Section>
    </>
  )
}

function describe(event: ExtensionSurfaceLifecycle): string {
  switch (event.type) {
    case 'shown': return `Shown in ${event.placement}`
    case 'hidden': return `Hidden from ${event.previous}`
    case 'placement': return `Moved from ${event.previous} to ${event.placement}`
    case 'mounted': return 'A host renderer attached'
    case 'visibility': return event.visible ? (event.covered ? 'Visible but covered' : 'Visible') : 'Not visible'
    case 'unmounted': return `Renderer detached (${event.reason})`
    case 'disposed': return `Disposed (${event.reason})`
  }
}
