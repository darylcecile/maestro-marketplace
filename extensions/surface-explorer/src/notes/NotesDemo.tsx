import { useEffect, useState } from 'react'
import { Action, Error as ErrorState, Form, Loading, Text, TextArea, useHost } from '@maestro/extensions'

const KEY = 'saved-note'

interface Note { text: string; savedAt: string }

type Load =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'ready' }

const messageOf = (error: unknown) => error instanceof Error ? error.message : String(error)

/** Loads and saves one note with host.state, so it outlives this React root, for example after Maestro restarts. */
export function NotesDemo() {
  const host = useHost()
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [draft, setDraft] = useState('')
  const [saved, setSaved] = useState<Note | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    // Ignore a result that arrives after a newer load started or the surface was disposed.
    let active = true
    setLoad({ status: 'loading' })
    host.state.get<Note>(KEY).then(
      note => {
        if (!active) return
        setSaved(note ?? null)
        setDraft(note?.text ?? '')
        setSaveError(null)
        setLoad({ status: 'ready' })
      },
      error => {
        if (active) setLoad({ status: 'failed', message: messageOf(error) })
      },
    )
    return () => { active = false }
  }, [host, attempt])

  const reload = () => setAttempt(n => n + 1)

  const save = async () => {
    setSaving(true)
    setSaveError(null)
    try {
      const note = { text: draft.trim(), savedAt: new Date().toLocaleString() }
      await host.state.set(KEY, note)
      setSaved(note)
      setDraft(note.text)
    } catch (error) {
      setSaveError(messageOf(error))
    } finally {
      setSaving(false)
    }
  }

  if (load.status === 'loading') return <Loading label="Loading your note…" />
  if (load.status === 'failed') {
    return <ErrorState title="Could not load your note" description={load.message} actions={<Action label="Retry" icon="refresh" onAction={reload} />} />
  }

  const unsaved = draft.trim() !== (saved?.text ?? '')
  return (
    <Form
      label="Note"
      submitLabel="Save note"
      submitting={saving}
      onSubmit={save}
      actions={<Action label="Reload" icon="refresh" disabled={saving} onAction={reload} />}
    >
      <TextArea name="note" label="Note" value={draft} onChange={setDraft} rows={6} maxLength={10_000} placeholder="Write something to keep for this task" />
      {saveError
        ? <Text text={`Save failed: ${saveError}. Your draft is unchanged; try again.`} tone="bad" />
        : <Text text={status(saved, unsaved)} variant="caption" tone={unsaved ? 'warn' : 'muted'} />}
    </Form>
  )
}

function status(saved: Note | null, unsaved: boolean) {
  if (unsaved) return 'Unsaved changes.'
  return saved ? `Saved ${saved.savedAt}.` : 'Nothing saved yet.'
}
