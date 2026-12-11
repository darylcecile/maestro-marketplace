import { LessonPage } from '../LessonPage.tsx'
import { LifecycleDemo } from './LifecycleDemo.tsx'
import source from './LifecycleDemo.tsx?source'
import notes from './lifecycle.md'

/** The lifecycle surface. */
export function LifecycleSurface() {
  return <LessonPage demo={<LifecycleDemo />} sources={[{ path: 'src/lifecycle/LifecycleDemo.tsx', text: source }]} notes={notes} />
}
