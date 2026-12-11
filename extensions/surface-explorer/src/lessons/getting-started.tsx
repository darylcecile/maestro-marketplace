import { Action, Actions, Section, useHost, useSurfaceId } from '@maestro/extensions'

/** Shows and hides this package's named surfaces with host.view. */
export function GettingStarted() {
  const host = useHost()
  const surfaceId = useSurfaceId()

  return (
    <Section
      title="Named surfaces"
      description="plugin.json declares three surfaces. provider.ts maps each id to a React component. Open the other two here."
    >
      <Actions>
        <Action label="Open Lifecycle" icon="layers" onAction={() => host.view.open('lifecycle')} />
        <Action label="Open Saved Notes" icon="file" onAction={() => host.view.open('notes')} />
        <Action label="Hide Explorer" icon="eye-off" onAction={() => host.view.close(surfaceId)} />
      </Actions>
    </Section>
  )
}
