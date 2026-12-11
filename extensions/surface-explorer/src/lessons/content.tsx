import { useState } from 'react'
import { Action, Detail, Icon, Image, Markdown, Metadata, Section, Separator, Stack, Text } from '@maestro/extensions'

const SUMMARY = `The compass icon ships in this package as \`assets/compass.svg\`.

Detail has header, metadata, actions and footer slots. Children fill the default slot.

- **Markdown** supports lists, \`code\` and [https links](https://github.com/darylcecile/maestro-marketplace).
- Raw HTML is skipped.`

/** Detail with every named slot, plus Metadata, Markdown, Text, Icon, Image and Separator. */
export function ContentLesson() {
  const [reviewed, setReviewed] = useState(false)

  return (
    <>
      <Detail
        title="Package asset"
        description="All named slots."
        header={<Icon name="image" label="Package image" />}
        metadata={
          <Metadata items={[
            { label: 'Format', value: 'SVG', icon: 'file' },
            { label: 'Status', value: reviewed ? 'Reviewed' : 'Needs review', icon: reviewed ? 'check' : 'warning', tone: reviewed ? 'good' : 'warn' },
          ]} />
        }
        actions={
          <Action label={reviewed ? 'Unreview' : 'Review'} icon={reviewed ? 'x' : 'check'} onAction={() => setReviewed(value => !value)} />
        }
        footer={<Text text="Images must be package-relative paths. URLs are not allowed." variant="caption" tone="muted" />}
      >
        <Image src="assets/compass.svg" alt="A compass" width={96} height={96} fit="contain" />
        <Separator />
        <Markdown content={SUMMARY} />
      </Detail>

      <Section title="Text" description="Host typography variants and tones. Text is never HTML.">
        <Text text="Heading" variant="heading" />
        <Text text="Body text wraps to the available width." />
        <Text text="Caption text" variant="caption" tone="muted" />
        <Text text="const answer = 42" variant="code" />
        <Stack direction="horizontal" gap="md" wrap>
          <Text text="Good" tone="good" />
          <Text text="Warn" tone="warn" />
          <Text text="Bad" tone="bad" />
          <Text text="Accent" tone="accent" />
        </Stack>
      </Section>

      <Section title="Icon" description="Names come from the host's fixed icon set, in three sizes.">
        <Stack direction="horizontal" gap="md" align="center">
          <Icon name="compass" label="Small compass" size="sm" />
          <Icon name="compass" label="Medium compass" size="md" />
          <Icon name="compass" label="Large compass" size="lg" tone="accent" />
          <Separator orientation="vertical" />
          <Icon name="check" label="Done" tone="good" />
          <Icon name="warning" label="Warning" tone="warn" />
          <Icon name="error" label="Error" tone="bad" />
        </Stack>
      </Section>
    </>
  )
}
