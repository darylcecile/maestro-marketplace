- **Stack** arranges children in a row or column. Props: `direction`, `gap`, `padding`, `align`, `justify`, `wrap`.
- **Grid** has 1–12 equal-width `columns`.
- **Section** groups content with a `title`, `description` and an `actions` slot.
- **Tabs** is controlled: pass `value` and update it in `onValueChange`. Its children must be `Tab` elements with unique values.
- **Split** has 2–8 panes. `sizes` are percentages that total 100. Update them in `onSizesChange`. `minSizes` and `maxSizes` bound each pane.
- **ScrollArea** owns a scroll viewport: `vertical`, `horizontal` or `both`.

Spacing values are `none`, `xs`, `sm`, `md` and `lg`. There is no `style` or `className`: the host owns all CSS.
