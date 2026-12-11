import { useState } from 'react'
import {
  Checkbox, DateField, Field, FileField, Form, NumberField, RadioGroup, Select, Slider, Switch, Text, TextArea, TextField,
  type FormValues,
} from '@maestro/extensions'

const CHANNELS = [
  { value: 'stable', label: 'Stable' },
  { value: 'beta', label: 'Beta' },
  { value: 'nightly', label: 'Nightly (retired)', disabled: true },
]
const PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
]

/** Simulated latency, so the form's submitting state is visible. */
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/** Form and Field with all ten controlled input types. */
export function FormsLesson() {
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [copies, setCopies] = useState<number | null>(1)
  const [channel, setChannel] = useState<string | null>(null)
  const [agreed, setAgreed] = useState(false)
  const [notify, setNotify] = useState(false)
  const [email, setEmail] = useState('')
  const [priority, setPriority] = useState<string | null>('normal')
  const [confidence, setConfidence] = useState(50)
  const [date, setDate] = useState<string | null>(null)
  const [files, setFiles] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState<FormValues | null>(null)

  const submit = async (values: FormValues) => {
    setSubmitting(true)
    try {
      await wait(800)
      // File tokens are opaque; show how many were chosen rather than the tokens.
      setSubmitted({ ...values, attachments: `${files.length} file token(s)` })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Form label="Release request" submitLabel="Submit request" submitting={submitting} onSubmit={submit}>
        <TextField name="ticket" label="Ticket" value="REL-42" readOnly description="Read-only: shown and submitted, but not editable." />
        <TextField name="title" label="Title" value={title} onChange={setTitle} required maxLength={80} placeholder="Short summary" />
        <TextArea name="summary" label="Details" value={summary} onChange={setSummary} rows={3} />
        <NumberField name="copies" label="Copies" value={copies} onChange={setCopies} min={1} max={10} step={1} />
        <Select name="channel" label="Channel" value={channel} onChange={setChannel} options={CHANNELS} placeholder="Choose a channel" required />
        <RadioGroup name="priority" label="Priority" value={priority} onChange={setPriority} options={PRIORITIES} orientation="horizontal" />
        <Slider name="confidence" label={`Confidence: ${confidence}%`} value={confidence} onChange={setConfidence} min={0} max={100} step={5} />
        <DateField name="due" label="Due date" value={date} onChange={setDate} min="2026-01-01" max="2027-12-31" />
        <Field label="Notifications" description="Email is disabled, and left out of the submission, until notifications are on.">
          <Switch name="notify" label="Notify me" value={notify} onChange={setNotify} />
          <TextField name="email" label="Email" input="email" value={email} onChange={setEmail} disabled={!notify} required />
        </Field>
        <FileField
          name="attachments"
          label="Attachments"
          description={`${files.length} file(s) selected. The host returns opaque tokens, never paths.`}
          value={files}
          onChange={setFiles}
          multiple
          extensions={['png', 'pdf', 'txt']}
        />
        <Checkbox name="agreed" label="I have reviewed the release notes" value={agreed} onChange={setAgreed} required />
      </Form>
      {submitted && <Text text={JSON.stringify(submitted, null, 2)} variant="code" />}
    </>
  )
}
