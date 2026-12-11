A React root belongs to the logical surface: one task, one extension, one surface id. It is not tied to a window.

| Event | Meaning |
| --- | --- |
| `shown` / `hidden` | The surface was shown or hidden. Hiding keeps the root. |
| `placement` | The host moved the surface between the dock, expanded view and a window. |
| `mounted` / `unmounted` | A host renderer attached or detached. This is not React mount or unmount. |
| `visibility` | Task navigation or an overlay changed whether the surface can be seen. |
| `disposed` | The task or extension was removed, or Maestro shut down. The root unmounts and effect cleanups run. |

- `useSurfaceStatus()` returns `{ placement, mounted, visible, covered }`.
- `useSurfaceLifecycle(listener)` receives each confirmed event, including `disposed`.
- Effects keyed on `visible && !covered` clean up when visibility changes as well as on disposal. Do not use them for work that must finish.
- React state is not saved when Maestro quits. Use `host.state` or `host.files` for data that must survive, as Saved Notes does.
