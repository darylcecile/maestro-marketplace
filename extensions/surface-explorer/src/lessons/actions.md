- **Actions** groups Action and Menu controls. `align` is `start` or `end`.
- **Action** runs `onAction`. If it returns a promise, set `pending` until it settles. Pending and disabled actions cannot run.
- **Menu** items are action objects with their own `onAction`. `destructive` marks dangerous items.
- **Loading**, **Empty** and **Error** are host states. Empty and Error have an `actions` slot for recovery.
- Import the SDK's `Error` as `ErrorState` to keep JavaScript's `Error`.
- Catch expected failures and show them, as the Save action does. Uncaught callback errors reach the host's error path.

The delays in this example are simulated so you can see each state.
