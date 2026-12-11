import { useState } from 'react'
import { Action, Grid, ScrollArea, Section, Split, Stack, Tab, Tabs, Text } from '@maestro/extensions'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const DEFAULT_SIZES = [40, 60]

/** Section, Tabs, Tab, Stack, Grid, Split and ScrollArea. */
export function LayoutLesson() {
  const [tab, setTab] = useState('overview')
  const [sizes, setSizes] = useState(DEFAULT_SIZES)
  const [day, setDay] = useState('Monday')

  return (
    <Stack gap="lg">
      <Section title="Stack" description="Rows or columns with a fixed gap, alignment and justification.">
        <Stack direction="horizontal" gap="sm" justify="between" align="center">
          <Text text="Build" />
          <Text text="Passing" tone="good" />
        </Stack>
      </Section>

      <Section title="Grid" description="Equal-width columns.">
        <Grid columns={3} gap="sm">
          <Stack gap="xs"><Text text="12" variant="heading" /><Text text="Open" variant="caption" tone="muted" /></Stack>
          <Stack gap="xs"><Text text="4" variant="heading" /><Text text="Review" variant="caption" tone="muted" /></Stack>
          <Stack gap="xs"><Text text="31" variant="heading" /><Text text="Done" variant="caption" tone="muted" /></Stack>
        </Grid>
      </Section>

      <Section title="Tabs" description="Controlled: the component owns the selected value.">
        <Tabs label="Project" value={tab} onValueChange={setTab}>
          <Tab value="overview" label="Overview">
            <Stack padding="sm"><Text text="Overview content." /></Stack>
          </Tab>
          <Tab value="activity" label="Activity">
            <Stack padding="sm"><Text text="Activity content." /></Stack>
          </Tab>
          <Tab value="archive" label="Archive" disabled>
            <Stack padding="sm"><Text text="Unavailable." /></Stack>
          </Tab>
        </Tabs>
      </Section>

      <Section
        title="Split"
        description={`Drag the divider. Sizes: ${sizes.map(Math.round).join('% / ')}%.`}
        actions={<Action label="Reset" icon="refresh" disabled={sizes.join() === DEFAULT_SIZES.join()} onAction={() => setSizes(DEFAULT_SIZES)} />}
      >
        <Split sizes={sizes} minSizes={[25, 25]} onSizesChange={setSizes}>
          <Stack padding="sm"><Text text="Navigation" /></Stack>
          <Stack padding="sm"><Text text="Content" /></Stack>
        </Split>
      </Section>

      <Section title="ScrollArea" description={`Scroll sideways to pick a day. Selected: ${day}.`}>
        <ScrollArea direction="horizontal">
          <Stack direction="horizontal" gap="sm">
            {DAYS.map(name => <Action key={name} label={name} icon={name === day ? 'check' : undefined} onAction={() => setDay(name)} />)}
          </Stack>
        </ScrollArea>
      </Section>
    </Stack>
  )
}
