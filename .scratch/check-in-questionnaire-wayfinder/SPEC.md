# Spec: Team-owned Check-in Questionnaires (implemented)

Status: implemented on branch `feat/custom-check-in-questionnaire`, migrated on **staging only** (2026-12-17).
Closes the open tickets of this map (03 staff views & CSV, 04 persist DailyEntry against a Version, 05 migrate to Version 1, 06 player fills the live Version) and answers the "Not yet specified" list in [map.md](map.md).

Language: this spec is English; all product copy is Spanish.

## 1. The decision in one paragraph

New normalized tables are the **source of truth** for questionnaire structure and answers. The existing `DailyEntry` metric columns (`recovery`, `energy`, `soreness`, `sleepHours`, `sleepQuality`, `rpe`, `duration`) stay as a **denormalized projection** written in the same transaction as the answers. Everything that already reads `DailyEntry` (stats cron, Carga/ACWR, care alerts, dashboards, AI context, CSV fixed columns) keeps working unchanged. Legacy `FormTemplate` / `FormQuestion` / `FormAssignment` / `FormSubmission` / `FormAnswer` stay in the schema but the player flow no longer reads or writes them; they are dropped in a later cleanup migration.

Why not "complementary table + legacy side by side": two sources of truth for the same answer drift. Why not "rewrite every reader to the new tables": dozens of readers change at once for no product gain. The projection keeps the blast radius at the write path (one server action) while the new model is free to grow.

## 2. Schema

```
Team 1─1 CheckInQuestionnaire ──liveVersionId──▶ QuestionnaireVersion (one live)
                         1─n QuestionnaireVersion (immutable, number 1..n, presetCode)
QuestionnaireVersion 1─n QuestionnaireItem (form PRE|POST, order, questionKey, metricKey?, type, label, helpText,
                                            required, min/max/step, options Json, presentation Json)
DailyEntry ──questionnaireVersionId──▶ QuestionnaireVersion   (sticky per day)
DailyEntry 1─n CheckInAnswer (itemId, value Json)  @@unique(dailyEntryId, itemId)
```

- `questionKey`: metric key (`recovery`, `rpe`, …) for **WellnessMetrics**, `q_<random>` for **Custom Questions**. Stable across versions when staff keep a question, which is what lets a future "stitch CSV across versions" work.
- `metricKey` non-null ⇔ the item is a WellnessMetric. Type and range are locked to the catalog (`METRIC_CATALOG` in `packages/database/check-in-questionnaire.ts`); staff can only rename the label, help text, form and order.
- `value Json` keeps one answer table for every type (number, boolean, option value, text) and leaves room for multi-select later without a migration.
- Code: pure domain in `packages/database/check-in-questionnaire.ts` (validation, presets, projection, answer parsing, change summary; 17 unit tests), persistence in `check-in-questionnaire-store.ts` (publish, ensure live, load, list).

## 3. Rules (as built)

| Rule | Where |
|---|---|
| One questionnaire per Team, one live Version, publishing creates N+1, no drafts, no reactivation | `publishQuestionnaireVersion` |
| A Version needs ≥1 question in total; an empty form means "not owed" that moment | `validateQuestionnaireDraft`, `recomputePlayerStreak` |
| Metric on both forms ⇒ load/care use the metric's default form | `resolveMetricSourceForms` |
| Custom Questions never feed load, care alerts or charts | `projectMetrics` ignores them |
| A day is bound to the Version of its first submission; later publish does not move it | `save-entry.ts` rejects a mismatched version with "El cuestionario de tu equipo ha cambiado. Recarga la página." |
| CSV never mixes Versions: one file per Version present in the range, custom columns appended | `loadTeamWellnessCsvGroups`, export dialog |
| A team without a questionnaire gets the long preset as v1 lazily | `ensureLiveQuestionnaireVersion` |
| Physio alert only when the version actually asked soreness | `save-entry.ts` |

Custom question types: `SCALE` (2–11 integer steps, shown as digits, icons — star/heart/bolt/smile — or letters, optional end labels), `NUMBER` (min/max/step), `SINGLE_SELECT` (2–12 options), `BOOLEAN`, `TEXT`. Every custom question can be optional ("Opcional · saltar" on the player side).

## 4. Migration `20261217010000_check_in_questionnaire`

Additive and backward compatible: only new tables, one nullable column on `DailyEntry`, and a backfill.

1. Each team gets `CheckInQuestionnaire` + Version 1 (`presetCode = legacy-v1`). Items come from the team's latest active team-level `FormAssignment` per moment (so a team on the TQR template keeps "recovery PRE + rpe POST"), else the long preset.
2. Every existing `DailyEntry` is bound to its team's Version 1.
3. A `CheckInAnswer` row is created from each non-null metric column, so history is readable through the new model too.

Ids are deterministic (`ciq_<teamId>`, `qv1_<teamId>`, `ca_<md5>`), so the backfill is idempotent by construction. Tested on PGlite with fixtures, then applied to staging: 7 teams, 7 live questionnaires, 845/845 entries bound, 5,049 answers; the "QA Parental Matrix" team kept its 2-question TQR form.

Rollback: drop the four new tables and the column; no existing data was modified.

## 5. Staff UX (Ajustes › Wellness › "Cuestionario de check-in")

- Tabs "Antes de la sesión" / "Después de la sesión"; each row shows Métrica/Personalizada, type, range; actions: move, edit, copy to the other form, remove.
- "Añadir pregunta": either a LoadZone metric (picker, locked type) or a custom question (type cards, live options for range/presentation/options, Obligatoria switch).
- Presets "Completa" / "Corta" replace the draft after confirmation.
- Sticky "Cambios sin publicar" bar → "Publicar versión N" confirmation listing added/removed questions and the consequence ("Los jugadores que ya han enviado el check-in de hoy siguen con la versión 1…").
- "Historial de versiones" with question counts and how many entries each version has.

Player UX: same one-question-at-a-time flow as before; metric questions keep their bespoke widgets; custom questions render from their type.

## 6. Integrations (Catapult and similar) — design only

Not implemented. The seam is already in the catalog: each metric has `source: "check_in" | "external"`.

```
IntegrationConnection (clubId|teamId, provider: CATAPULT|POLAR|…, credentialsRef, status, lastSyncAt)
ExternalPlayerLink   (connectionId, playerId, externalAthleteId)          @@unique(connectionId, externalAthleteId)
ExternalMetricReading(connectionId, playerId, date, teamSessionId?, metricKey, value Decimal, unit,
                      externalId, recordedAt, raw Json)                   @@unique(connectionId, externalId)
```

- Readings are **not** questionnaire answers: they are device data with their own provenance and idempotency key. They live beside `CheckInAnswer`, not inside it.
- New external metrics (`totalDistance`, `hsr`, `playerLoad`, `sprints`, …) are added to `METRIC_CATALOG` with `source: "external"`; they can never be placed on a form.
- Load models that want external data read `ExternalMetricReading` directly or a new projection table, exactly like `DailyEntry` columns project check-in answers today.
- Sync = a cron/webhook per provider writing readings idempotently; a staff "Integraciones" page manages connections and athlete mapping.

## 7. Decisions taken without an answer (assumptions)

Questions were posted before 00:50 Madrid; with no answer, the recommended option was taken:

1. **Staging = own branch + staging DB**, not a merge to `dev`. Nothing touched production.
2. **DB strategy** = new tables + metric columns as projection; legacy Form* tables kept, unused, to drop later.
3. **Demo club** seeded on staging ("Loadzone Demo", Primer Equipo) with Version 1 and answers.
4. **Catapult** = design-level only (section 6).

Further assumptions: who may publish = same permission as the current wellness settings; the per-Session form override (`FormAssignment.teamSessionId`, unused in data) is dropped; `duration` is not asked in v1 because it comes from session minutes, but it can be added as a POST metric.

## 8. Follow-ups

- Cleanup migration: stop `updateTeamFormAssignment`, `team-settings.ts`, `create-team.ts` and bootstrap templates from writing `FormAssignment`, then drop the Form* tables and `DailyEntry.formSubmissionId`.
- Staff Wellness views: a version switcher on player/team views so custom answers show in-app (today they are CSV-only, as specified).
- Stitched CSV across versions by `questionKey`.
- Builder drag-and-drop reorder and a phone preview of the form.
- Pre-existing test noise: `session-minute-defaults.test.ts` and `trained-rpe.test.ts` fail when `.claude/worktrees/*` exists because they scan the repo tree; biome also trips on nested configs there.

## 9. How to review on staging (demo team)

1. Run the staff app (`apps/app`, port 3000) and player app (`apps/player`, port 3003) against staging, sign in as the demo staff user (credentials in `.scratch/custom-check-in/demo-credentials.local`, not committed).
2. Ajustes › Wellness: version 2 is already published with "¿Cómo de motivado llegas hoy?" (stars, PRE) and "¿Qué parte del entreno te ha costado más?" (single choice, optional, POST).
3. Player link of a player without today's entry → 6 PRE + 2 POST questions. A player who already answered today stays on Version 1 (sticky rule).
4. Wellness › Exportar → two files, `…-cuestionario-v1.csv` and `…-cuestionario-v2.csv`; v2 has the two custom columns.
