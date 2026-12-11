import type { ComponentType } from 'react'
import { Markdown } from '@maestro/extensions'
import type { SourceFile } from '../LessonPage.tsx'
import { ActionsLesson } from '../lessons/actions.tsx'
import actionsSource from '../lessons/actions.tsx?source'
import actionsNotes from '../lessons/actions.md'
import { CollectionsLesson } from '../lessons/collections.tsx'
import collectionsSource from '../lessons/collections.tsx?source'
import collectionsNotes from '../lessons/collections.md'
import { ContentLesson } from '../lessons/content.tsx'
import contentSource from '../lessons/content.tsx?source'
import contentNotes from '../lessons/content.md'
import { FormsLesson } from '../lessons/forms.tsx'
import formsSource from '../lessons/forms.tsx?source'
import formsNotes from '../lessons/forms.md'
import { GettingStarted } from '../lessons/getting-started.tsx'
import gettingStartedSource from '../lessons/getting-started.tsx?source'
import gettingStartedNotes from '../lessons/getting-started.md'
import { LayoutLesson } from '../lessons/layout.tsx'
import layoutSource from '../lessons/layout.tsx?source'
import layoutNotes from '../lessons/layout.md'
import specialistsSource from '../lessons/specialists.tsx?source'
import specialistsGuide from '../lessons/specialists.md'
import manifestSource from '../../plugin.json?source'
import providerSource from '../provider.ts?source'

/** Designer and WebView need their own manifest declarations and provider contracts, so this chapter is a guide rather than a live demo. */
const SpecialistsGuide = () => <Markdown content={specialistsGuide} />

export interface Chapter {
  id: string
  label: string
  Demo: ComponentType
  sources: SourceFile[]
  notes?: string
}

const lesson = (name: string, text: string): SourceFile => ({ path: `src/lessons/${name}`, text })

export const CHAPTERS: Chapter[] = [
  {
    id: 'getting-started', label: 'Getting started', Demo: GettingStarted, notes: gettingStartedNotes,
    sources: [{ path: 'plugin.json', text: manifestSource }, { path: 'src/provider.ts', text: providerSource }, lesson('getting-started.tsx', gettingStartedSource)],
  },
  { id: 'layout', label: 'Layout', Demo: LayoutLesson, notes: layoutNotes, sources: [lesson('layout.tsx', layoutSource)] },
  { id: 'collections', label: 'Collections', Demo: CollectionsLesson, notes: collectionsNotes, sources: [lesson('collections.tsx', collectionsSource)] },
  { id: 'content', label: 'Content', Demo: ContentLesson, notes: contentNotes, sources: [lesson('content.tsx', contentSource)] },
  { id: 'forms', label: 'Forms', Demo: FormsLesson, notes: formsNotes, sources: [lesson('forms.tsx', formsSource)] },
  { id: 'actions', label: 'Actions and feedback', Demo: ActionsLesson, notes: actionsNotes, sources: [lesson('actions.tsx', actionsSource)] },
  {
    id: 'specialists', label: 'Designer and WebView', Demo: SpecialistsGuide,
    sources: [lesson('specialists.tsx', specialistsSource)],
  },
]
