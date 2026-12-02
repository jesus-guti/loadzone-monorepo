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

## Task workflow

Applies when the maintainer asks you to implement or fix a Linear issue. A read-only question about an issue triggers none of this.

1. Move the issue to **In Progress** when you start.
2. Work on a branch created from `main`, named with the issue's Linear git branch name.
3. When the work is verified, commit, push and open a pull request. Include the issue ID in the pull request title or description.
4. Move the issue to **In Review** and comment with what changed and how it was verified.
5. Ask before merging the pull request or marking the issue **Done**.

If verification fails or is not possible, stop before step 3 and say why.
