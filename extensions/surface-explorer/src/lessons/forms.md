Every field is controlled: pass `value` and update it in `onChange`.

| Component | Value type |
| --- | --- |
| TextField, TextArea | `string` |
| NumberField | `number \| null` |
| Select, RadioGroup | `string \| null` (an enabled option) |
| Checkbox, Switch | `boolean` |
| Slider | `number` |
| DateField | `YYYY-MM-DD` string or `null` |
| FileField | `string[]` of host tokens |

- `onSubmit(values)` receives values keyed by field `name`. Read-only fields are included. Disabled fields are not.
- Empty `required` fields show inline errors and block submission. Submit the form empty to try it.
- `submitting` shows progress and blocks another submit. `disabled` disables the whole form.
- **Field** groups related inputs under one label.
- **FileField** needs the `dialogs` capability. It returns opaque tokens from the owner's file dialog, never paths. To read the files, also request `files` and call `host.importFiles(token)`. This example only counts tokens.
- Forms cannot be nested, and field names must be unique within a form.
