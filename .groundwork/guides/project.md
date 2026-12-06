# Project context

This repository publishes `catalog.json` for Maestro. Standalone skills use the catalogue; `.github/plugin/marketplace.json` lists plugins only. See [the README](../../README.md#configure-a-source) for pinned source and license requirements and [AUDITS.md](../../AUDITS.md) for provenance.

## Catalogue validation

Run `groundwork verify catalog` from the repository root. The check uses Python 3 with the existing `jsonschema` package to validate the complete catalogue against `schema/catalog.schema.json`, then checks patch whitespace. It requires no app instance or package installation.

For a new source, also fetch its pinned package tree and any external license to confirm availability and regular-file compatibility. Save this task-specific evidence outside the checkout. Schema validation alone does not prove an installation in Maestro.
