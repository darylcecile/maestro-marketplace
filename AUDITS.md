# External reports and source provenance

Reviewed against public upstream sources on 2026-12-01 unless a row states otherwise.

| Entry | Source evidence | External audit evidence |
| --- | --- | --- |
| oc-harness | [`plugins/oc-harness` at `25fbb76`](https://github.com/darylcecile/maestro-marketplace/tree/25fbb768b00e694c99c802f7c3d7a520d799db5b/plugins/oc-harness); MIT license and [attributed OpenCode adaptations](plugins/oc-harness/THIRD_PARTY_NOTICES.md). Reviewed provider SHA-256: `53224a021ed71bb0a37869c235b5ae8679dab3ffd921256fb7365360fa419bc1`. | No external vendor audit recorded. Source review and integrity verification are not vendor certification. |
| Frontend design skill | [`anthropics/skills` at `e4bb5d9`](https://github.com/anthropics/skills/tree/e4bb5d960d87126ff3b3a8af1a104b7db67560ba/skills/frontend-design); SKILL.md and bundled Apache-2.0 LICENSE.txt | [Snyk report on skills.sh](https://skills.sh/anthropics/skills/frontend-design/security/snyk): Pass, LOW, no issues detected; assessed 2026-09-15. **Assessed revision not disclosed; pinned-version applicability unknown.** |
| Extract taste | [`ibelick/skills` at `aa3806d`](https://github.com/ibelick/skills/tree/aa3806d9817883d1c9d7a0a31d14d22d2da06571/skills/extract-taste); SKILL.md, measure.mjs and bundled canvas assets. Root [MIT LICENSE](https://github.com/ibelick/skills/blob/aa3806d9817883d1c9d7a0a31d14d22d2da06571/LICENSE), copyright 2026 Julien Thibeaut, preserved through `source.licensePath`. Reviewed 2026-12-06. | No attributed report recorded. |
| React best practices | [`vercel-labs/agent-skills` at `5a37a63`](https://github.com/vercel-labs/agent-skills/tree/5a37a6329fbad3666c3207392a6a7c0110e92efb/skills/react-best-practices); MIT declared in SKILL.md and upstream README. Upstream package has no separate license file; existing declarations are preserved. | No attributed report recorded. |
| Frontend design plugin | [`anthropics/claude-plugins-official` at `d9e78ca`](https://github.com/anthropics/claude-plugins-official/tree/d9e78ca5fbf5333a08959c6a0f0ae8cdda83c938/plugins/frontend-design); `.claude-plugin/plugin.json`, complete skill folder and Apache-2.0 license files | No package-wide attributed report recorded. The standalone skill's report is not reused as a plugin audit. |
| Exa search plugin | [`exa-labs/exa-mcp-server` at `dc5119d`](https://github.com/exa-labs/exa-mcp-server/tree/dc5119ddb8b2362c7d10d5c9e31a95e2d7cdd8a5); Agent Plugins 1.0 manifests, portable skills, hosted HTTPS MCP configuration and MIT license | No attributed report recorded. Remote availability and read-only tool annotations are checked by the host at activation, not asserted by this source review. |

The legacy manifest location and marketplace source shape were checked against [GitHub's CLI plugin reference](https://docs.github.com/en/copilot/reference/cli-plugin-reference). Canonical root manifests follow [Agent Plugins](https://agent-plugins.org).

These are attributed links to published findings, not an independent security audit or an assurance of future package versions. Updating a source revision does not update an audit's assessed revision.
