import { useState } from 'react'
import { Select, Stack } from '@maestro/extensions'
import { LessonPage } from '../LessonPage.tsx'
import { CHAPTERS } from './chapters.tsx'

/** The explorer surface: pick a chapter, then switch between its demo, source and notes. */
export function Explorer() {
  const [chapterId, setChapterId] = useState(CHAPTERS[0]!.id)
  const chapter = CHAPTERS.find(candidate => candidate.id === chapterId) ?? CHAPTERS[0]!

  return (
    <Stack gap="none">
      <Stack padding="md">
        <Select
          name="chapter"
          label="Chapter"
          value={chapter.id}
          options={CHAPTERS.map(({ id, label }) => ({ value: id, label }))}
          onChange={value => { if (value) setChapterId(value) }}
        />
      </Stack>
      <LessonPage demo={<chapter.Demo />} sources={chapter.sources} notes={chapter.notes} />
    </Stack>
  )
}
