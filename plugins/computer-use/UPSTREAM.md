# Upstream provenance

- Source: https://github.com/pmndre/pine
- Pinned commit: `097a20a7fb20d004dc1c6c761caf700fa3ecec3f`
- License: MIT, Copyright (c) 2026 Paul Henschel — full text in `LICENSE-PINE`.

| Package file | Upstream file | Changes |
|---|---|---|
| `src/computer.ts` | `mcp/computer.ts` (tools, outline, keys, windows, coordinates, `computer()`) | MCP stdio server and helper spawn replaced by host `request`; `authorize` before app/screen calls; `shot` bytes from host; no `status {ask}`; self identities `com.maestro.desktop` / `maestro(.exe)` (overridable); text says Maestro; pill text "Maestro is using your computer" |
| `src/session.ts` | `src/computer.ts` | `computerSession` dropped (host gate); `toolAccess` added; no Node imports |
| `src/helper-client.ts` | `mcp/computer.ts` start/wire/ask/stop, `mcp/lib.ts` `onLines` | separated for the host; ok answers stripped of `id`/`ok`; "building"/"timeout" codes |
| `helpers/computer.swift` | `mcp/computer.swift` | demo name; `MAESTRO_PROTECTED_*` env marks host apps; final same-app hit check before click/drag/scroll |
| `helpers/computer.cs` | `mcp/computer.cs` | `MAESTRO_PROTECTED_*` env marks host apps; comment |
| `helpers/computer-linux.py` | `mcp/computer-linux.py` | demo name; `MAESTRO_PROTECTED_*` env marks host apps |
| `test/computer.test.ts` | `test/computer.test.ts` | stand-in helper through the request transport; daemon/gate tests not ported (host owns them) |

Overlay colours use Maestro's blue accent (`#4c82f7`) and neutral pill palette, as requested. Geometry, capture exclusion and timing (`GLOW_MS` 5500, `GLOW_NOTICE_MS` 2800) retain Pine's behaviour. Every ported file starts with a header naming its upstream path, the commit and the MIT notice.
