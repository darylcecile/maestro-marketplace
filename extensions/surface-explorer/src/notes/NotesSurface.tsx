import { LessonPage } from '../LessonPage.tsx'
import { NotesDemo } from './NotesDemo.tsx'
import source from './NotesDemo.tsx?source'
import notes from './notes.md'

/** The notes surface. */
export function NotesSurface() {
  return <LessonPage demo={<NotesDemo />} sources={[{ path: 'src/notes/NotesDemo.tsx', text: source }]} notes={notes} />
}
