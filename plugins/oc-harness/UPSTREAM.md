# Upstream provenance

- Repository: https://github.com/anomalyco/opencode
- Version: 2.4.3
- Commit: `ec1c269ff43bee3a793bd156689318eb08d0a9d1`
- License: MIT (`LICENSE` at that commit)
- `packages/util/src/patch.ts` → `src/patch.ts`: adapted parsing/context search,
  whitespace matching, replacements and BOM handling; native exceptions replace
  Effect Result/Schema dependencies. Heredoc/environment-ID wrappers are omitted;
  duplicate target paths are rejected by the host rather than sequentially applied.
- `packages/core/src/plugin/system-prompt/gpt-astra.txt` → `instructions` in
  `src/index.ts`: selected public communication, scope, code quality, skill-selection
  and evidence guidance, rewritten for Maestro's Copilot/session boundaries.

Only public upstream source is reused. No personal skills, preferences, account
configuration, private integrations or session instructions are distributed.

To update: inspect the public upstream diff, update this provenance, rebuild the
single provider, and update Maestro's reviewed provider SHA-256 pin. A changed
provider is rejected until the host's supported pin is updated.
