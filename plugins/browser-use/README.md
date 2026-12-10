# browser-use

Lets the agent of a Maestro task work in **your own** Chrome, Brave or Edge, with your logins: in a tab group named
**Maestro**, next to your own tabs.

## Connect your browser

1. In Maestro, open the browser-use extension's settings and choose **Connect**. Pick Chrome, Brave or Edge if you use more than one.
2. Maestro shows a folder. In that browser, open the extensions page (`chrome://extensions`, `brave://extensions` or
   `edge://extensions`), turn on **Developer mode**, choose **Load unpacked** and select the folder.
3. Keep the browser open. The extension finds Maestro by itself within half a minute; the settings show the browser as
   connected. The extension's toolbar button shows the same.

## What the agent can do

- **browser_use_connect** attaches the task to your browser. **browser_use_disconnect** lets go: the tabs the agent
  opened close, your tabs stay.
- The agent works only in the tabs of the Maestro group: the ones it opens, and the ones you drag into the group to hand
  to it. Drag a tab out to take it back.
- A blue glow and a pointer labelled Maestro show in a tab while the agent works there.
- The page tools are Playwright's (snapshot, click, type, screenshot and more), named `browser_use_*` so they never clash
  with the tools of Maestro's own embedded browser. Files they make, such as traces, videos
  and PDFs, are kept with the task.

## Settings

| Setting | What it does |
|---|---|
| Agent tools | **core**: tools to read and use pages. **all**: every tool of the capabilities you turn on. **list**: only the tools in Tool list. |
| Tool list | The tools the agent gets when Agent tools is **list**. |
| Blocked tools | Tools that the agent never gets, e.g. `browser_use_evaluate`. |
| Extra capabilities | **storage**: cookies and site storage. **network**: request routes and offline mode. **devtools**: tracing, video and highlights. **pdf**: save a page as PDF. **testing**: checks and locators. **config**: read the browser setup. |
| Screenshots with pictures | Turn off for a model that cannot see images. |

## Safety

The agent only sees the tabs in its group, never your other tabs. It cannot install anything or read files on your
computer. Pages are treated as outside content. Your browser is your own: Maestro does not filter where it goes.

Based on [Pine](https://github.com/pmndre/pine) by Paul Henschel (MIT). See `NOTICE`.
