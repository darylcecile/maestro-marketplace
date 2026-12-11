- Named slots are React-node props. `children` fills the default slot.
- **Detail** slots: `header`, `metadata`, `actions`, `footer`.
- **Metadata** shows label and value rows, with an optional icon and tone.
- **Markdown** takes `content` or plain-text children. Raw HTML is skipped and only https links open.
- **Text** takes `text` or plain-text children. Variants: `body`, `heading`, `caption`, `code`. Tones: `default`, `muted`, `good`, `warn`, `bad`, `accent`.
- **Icon** names come from the host's fixed set, such as `compass`, `layers` and `file`. SVG markup and URLs are not accepted.
- **Image** `src` is a path inside your package, such as `assets/compass.svg`. Supported formats include SVG, PNG, JPEG, WebP and GIF.
- **Separator** is horizontal by default.

Put text inside Text or Markdown, not directly under layout components.
