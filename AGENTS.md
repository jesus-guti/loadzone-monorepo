# Agent instructions

## Language convention (this repository)

- **Repository files** (`CONTEXT.md`, PRDs under `.scratch/`, `docs/**`, ADRs, issue markdown, code comments meant for maintainers): write in **English**.
- **Product UI copy** in apps: use **Spanish** (and keep translation/i18n patterns consistent with each app’s approach).
- **Grill sessions** (the agent interviews the maintainer): you may ask the maintainer questions in **Spanish** for clarity; anything **saved to the repo** from those sessions (glossary updates, PRDs, ADRs, specs) must be **English**.

## Agent skills

### Issue tracker

Issues live in Linear (team `Jesus-guti-workspace`, project LoadZone); create/update via Linear MCP. PRDs may still live under `.scratch/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Five triage roles use the default strings (`needs-triage`, …) as Linear labels under group `Triage`. See `docs/agents/triage-labels.md`.

### Domain docs

**Single-context** layout: `CONTEXT.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Product direction

Staff ICP pivot (preparador físico, Match Day–centric planning, **Carga**, minimize time-in-app): see `docs/agents/product-direction.md` and always-on rule `loadzone-product-direction.mdc`.

## Project rules

The rules live in `.cursor/rules/`. Before editing code, read `loadzone-core.mdc` and every other rule whose row matches the work.

| Rule file | Read when |
| --- | --- |
| `loadzone-core.mdc` | Always |
| `loadzone-product-direction.mdc` | Planning or building staff features |
| `loadzone-design-system.mdc` | UI in `apps/app`, `apps/player` or `packages/design-system` |
| `loadzone-architecture.mdc` | Code or data flow in `apps/app`, `apps/player` or `apps/api` |
| `loadzone-admin-shell.mdc` | Staff app screens and navigation |
| `loadzone-player-pwa.mdc` | Anything in `apps/player` |
| `loadzone-content-design.mdc` | UI copy |
| `loadzone-loading-ux.mdc` | Loading states |
| `loadzone-server-actions.mdc` | Server Actions |
| `loadzone-testing.mdc` | Tests, validation, business rules or bug fixes |
| `loadzone-spec-driven.mdc` | Non-trivial features or multi-file refactors |
