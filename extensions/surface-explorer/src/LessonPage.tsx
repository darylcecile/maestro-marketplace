import { useState, type ReactNode } from 'react'
import { Markdown, Stack, Tab, Tabs } from '@maestro/extensions'

export interface SourceFile {
  /** Package-relative path shown above the code. */
  path: string
  /** Exact file text, from a `?source` import. */
  text: string
}

export interface LessonPageProps {
  /** The live example. */
  demo: ReactNode
  sources: SourceFile[]
  /** Markdown notes about the example. */
  notes?: string
}

/** Demo, Source and Notes tabs for one example, in one column so it stays readable in the dock. */
export function LessonPage({ demo, sources, notes }: LessonPageProps) {
  const [tab, setTab] = useState('demo')
  const value = tab === 'notes' && !notes ? 'demo' : tab
  return (
    <Tabs label="Example" value={value} onValueChange={setTab}>
      <Tab value="demo" label="Demo" icon="play">
        <Stack gap="md" padding="md">{demo}</Stack>
      </Tab>
      <Tab value="source" label="Source" icon="code">
        <Stack padding="md">
          <Markdown content={sources.map(file => `\`${file.path}\`\n\n${fenced(file.text, language(file.path))}`).join('\n\n')} />
        </Stack>
      </Tab>
      {notes && (
        <Tab value="notes" label="Notes" icon="info">
          <Stack padding="md">
            <Markdown content={notes} />
          </Stack>
        </Tab>
      )}
    </Tabs>
  )
}

function language(path: string) {
  return path.slice(path.lastIndexOf('.') + 1)
}

/** Wraps text in a code fence longer than any backtick run inside it. */
function fenced(text: string, lang: string) {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map(run => run.length))
  const fence = '`'.repeat(longest + 1)
  return `${fence}${lang}\n${text.trimEnd()}\n${fence}`
}
