# Third-party notices

Designer ports and bundles the following software. Full license texts ship in each package's distribution; the
Pine license, which applies to all ported source, is reproduced in `LICENSE-PINE`.

| Component | Version | License | Where |
|---|---|---|---|
| Pine (pmndre/pine) | commit 097a20a7fb20d004dc1c6c761caf700fa3ecec3f | MIT, Copyright (c) 2026 Paul Henschel | ported source in `src/` (see `UPSTREAM.md`) |
| shadcn `tailwind.css` | 4.24.1 | MIT, Copyright (c) 2023 shadcn | vendored as `src/renderer/shadcn-tailwind.css` |
| React, React DOM, scheduler | 19.3.1 / 0.28.0 | MIT, Copyright (c) Meta Platforms, Inc. and affiliates | bundled in `dist/renderer/index.js` |
| UI SDK (`@ui-sdk/react`, `@ui-sdk/core`) | 0.1.0-beta.20 | Apache-2.0, Vercel | bundled in `dist/renderer/index.js` |
| lucide-react | 1.84.0 | ISC, Copyright (c) Lucide Contributors | bundled icons |
| class-variance-authority | 0.7.1 | Apache-2.0, Copyright Joe Bell | bundled |
| cn / clsx | 0.5.2 / 2.1.1 | MIT | bundled |
| Tailwind CSS, tw-animate-css | 4.3.5 / 1.4.0 | MIT | generated CSS in `dist/renderer/index.css` |
