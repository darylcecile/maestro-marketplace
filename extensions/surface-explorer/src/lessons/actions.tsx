import { useState } from 'react'
import { Action, Actions, Empty, Error as ErrorState, Loading, Menu, Section, Text, useHost } from '@maestro/extensions'

type Status = 'ready' | 'loading' | 'empty' | 'failed'

/** Simulated latency, so pending and loading states are visible. */
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/** Actions, Action and Menu, with Loading, Empty and Error states that recover. */
export function ActionsLesson() {
  const host = useHost()
  const [saving, setSaving] = useState(false)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [status, setStatus] = useState<Status>('ready')
  const [lastAction, setLastAction] = useState('None yet')

  // A real host.state write; the action stays pending until the promise settles.
  const save = async () => {
    setSaving(true)
    try {
      await wait(600)
      const at = new Date().toLocaleTimeString()
      await host.state.set('actions-lesson.saved-at', at)
      setSavedAt(at)
      setSaveError(null)
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : String(error))
    } finally {
      setSaving(false)
    }
  }

  const reload = async (outcome: 'ready' | 'failed') => {
    setStatus('loading')
    await wait(800)
    setStatus(outcome)
  }

  return (
    <>
      <Section title="Actions and Menu" description={`Last menu choice: ${lastAction}.`}>
        <Actions>
          <Action label={saving ? 'Saving…' : 'Save'} icon="download" pending={saving} onAction={save} />
          <Action label="Publish" icon="upload" disabled />
          <Menu label="More" icon="more-horizontal" items={[
            { label: 'Duplicate', icon: 'copy', onAction: () => setLastAction('Duplicate') },
            { label: 'Rename', icon: 'edit', onAction: () => setLastAction('Rename') },
            { label: 'Archive', icon: 'folder', disabled: true },
            { label: 'Delete', icon: 'trash', destructive: true, onAction: () => setLastAction('Delete') },
          ]} />
        </Actions>
        {saveError
          ? <Text text={`Save failed: ${saveError}`} tone="bad" />
          : <Text text={savedAt ? `Saved with host.state at ${savedAt}.` : 'Not saved yet.'} variant="caption" tone="muted" />}
      </Section>

      <Section
        title="Loading, Empty and Error"
        description="Each state offers a way forward."
        actions={
          <Menu label="Show state" items={[
            { label: 'Load successfully', icon: 'refresh', onAction: () => reload('ready') },
            { label: 'Load with an error', icon: 'error', onAction: () => reload('failed') },
            { label: 'Clear everything', icon: 'trash', destructive: true, onAction: () => setStatus('empty') },
          ]} />
        }
      >
        <FeedbackState status={status} onRetry={() => reload('ready')} onRestore={() => setStatus('ready')} />
      </Section>
    </>
  )
}

function FeedbackState({ status, onRetry, onRestore }: { status: Status; onRetry(): Promise<void>; onRestore(): void }) {
  if (status === 'loading') return <Loading label="Loading items…" />
  if (status === 'empty') {
    return <Empty title="No items" description="Everything was cleared." icon="list" actions={<Action label="Restore items" icon="refresh" onAction={onRestore} />} />
  }
  if (status === 'failed') {
    return <ErrorState title="Could not load items" description="The simulated request failed." actions={<Action label="Retry" icon="refresh" onAction={onRetry} />} />
  }
  return <Text text="3 items loaded." />
}
