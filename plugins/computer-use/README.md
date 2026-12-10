# Computer use

Lets a Maestro task worker use the native apps on your computer: read a window as an outline, press buttons, fill fields, pick menu entries, take screenshots, click, drag, scroll, type and press keys. It works on your real desktop (no virtual machine) and records nothing. A green glow and a "Maestro is using your computer" notice show while it acts.

- Maestro asks you before the worker touches each app, and separately before a whole-screen screenshot.
- It never clicks or types in Maestro itself.
- macOS needs Accessibility, and Screen Recording for screenshots (quit and reopen Maestro after granting). Windows works without extra setup except for apps running as administrator. Linux needs an X11 session and `python3-pyatspi python3-xlib xdotool imagemagick`.

Ported from Pine (MIT); see `UPSTREAM.md` and `NOTICE`.
