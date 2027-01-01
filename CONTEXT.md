# LoadZone

LoadZone is an amateur football wellness and load monitoring product: staff manage teams and content in the staff app; players submit check-ins from the player app. This file is the **shared domain vocabulary** between product and engineering.

## Language

**Product mark**:
The LoadZone symbol plus the wordmark “LoadZone”. The symbol is an abstract load or zone form in the sage brand family. It identifies the product on staff sign-in and in the staff shell. It is not a **Club** logo or a **Team** logo.
_Avoid_: A letter cut out of a shield; a ball, pitch, or shirt as the symbol; using the Product mark where Club or Team branding belongs.

**Club**:
Sports organisation that groups teams and shared resources (club-scoped records such as stored exercises stay in the database; the staff app does not show them).
_Avoid_: “Tenant” in business-facing prose.

**Team**:
A squad within a club; the unit players belong to and seasons are scoped under.
_Avoid_: “Squad” as the canonical term if the product consistently says **Team**.

**Season**:
A dated work or competition window for one team; frames daily entries and aggregate stats for that period.
_Avoid_: “Campaign” unless product copy standardises it over **Season**.

**Player**:
A person on a team roster who submits wellness check-ins. May link to a **User** account or operate via the player’s public access token (do not confuse that token with push subscriptions) or via a Google account linked to that Player. Primary daily operator of `apps/player` across all **Age Bands**.
_Avoid_: “User” when you only mean the roster record—that is **Player**.

**User**:
A login identity for the staff app. Distinct from **Player** (roster) and from **Guardian**. Email is the stable login identifier; only a **Super Admin** may change it. A User may hold one or more Club **Memberships**. A Player’s linked Google account opens only that Player in `apps/player` and never creates a User. Guardian logins are out of this vocabulary until product work lands.
_Avoid_: Calling a Coordinator or staff person “Admin”; “account” when you mean **User** or **Membership**; self-serve email change in this wave.

**Membership**:
The User’s role inside one **Club**: **Coordinator**, **Staff**, or (unused for staff login) **Player**. Privileges are Club-scoped. At most one Membership per User per Club (`@@unique([userId, clubId])`). A User without a Membership is not Club staff. Coordinator or Super Admin may change STAFF ↔ COORDINATOR in place, subject to **Last Coordinator**.
_Avoid_: Treating **Super Admin** as a Membership; “Admin” as a Membership role.

**Coordinator**:
Club-scoped Membership that operates the Club and may invite other staff Users into that Club. Creates Teams. Product “admin del club” maps here — there is no Membership named Admin.
_Avoid_: Super Admin; a second Club-owner title.

**Staff** (Membership):
Club-scoped Membership that uses the staff workspace (wellness, injuries, sessions, …) but does not invite Users or create Teams.
_Avoid_: Using “staff” only as informal English for every logged-in User including Coordinators.

**Super Admin**:
Platform operator **User** (not a Club Membership). In the staff app they choose which **Club** they operate, and separately manage Clubs: create them, invite, attach an existing User immediately, transfer a Membership, revoke, or delete a User who is not a Super Admin, without impersonating another User. Same person may also hold Memberships; the platform flag is a separate axis. A Super Admin is minted at bootstrap or granted by an existing Super Admin — never by a Coordinator.
_Avoid_: Club “owner”; implying Super Admin is COORDINATOR of every Club; session impersonation as the support model; deleting a Super Admin.

**Staff Invitation**:
How a person who is not yet a **User** joins a **Club**, and how a **Coordinator** adds staff: a Coordinator of that Club, or a **Super Admin**, issues a one-time link; the person sets a password and receives a **Membership** as Coordinator or Staff (always all Teams of that Club in this wave). If the email already belongs to a User, accepting a Coordinator’s invitation attaches another Membership. A Super Admin may skip the invitation and attach that existing User immediately (**Operator Membership**). A pending invite expires; it may be resent (new token) or cancelled; at most one pending invite per email per Club. The issuer copies the link; sending mail is not part of this wave. Public self-signup for staff is deferred.
_Avoid_: Open registration; one email per Club; per-Team Membership as the v1 invite rule; temporary passwords as the normal invite path; never-expiring invite links; treating a Super Admin’s immediate attach of an existing User as a Staff Invitation.

**Password reset**:
A **User** who forgot their password requests a one-time hashed email link (TTL 1 hour) from sign-in, then sets a new password. Signed-in Users change password in **Cuenta** with the current password. The email field there stays read-only. There is no `mustChangePassword` and no temporary password.
_Avoid_: NextAuth VerificationToken for this flow; leaking whether an email exists; auto-login after reset.

**Last Coordinator**:
A **Club** that already has a Coordinator **Membership** must keep at least one. Revoking, demoting, transferring away, or deleting that last Coordinator is refused. A new Club may have zero Coordinators while its first **Staff Invitation** is pending. A **Super Admin** invites or attaches another Coordinator instead of leaving a Club that already had one unable to invite.
_Avoid_: Auto-promoting Staff; treating a brand-new Club with a pending first invite as already in breach; Clubs with zero Coordinators as a normal state after someone has joined.

**Membership Revocation**:
Removing a **Membership** so that **User** can no longer act in that **Club**. The User record remains (they may still have other Clubs or later invites). Not **User deletion**.
_Avoid_: “Delete user” when you only mean leave a Club.

**Operator Membership**:
A **Membership** a **Super Admin** creates at once on an existing **User**, as Coordinator or Staff, with no **Staff Invitation**. It is the first Coordinator when that email already has a User, another Club for a User who stays in the others, and the destination of a **Membership Transfer**.
_Avoid_: Calling it an invitation; a temporary password; a Coordinator creating a Membership without the person accepting.

**Membership Transfer**:
A **Super Admin** gesture that removes a **User**’s **Membership** in one **Club** and creates an **Operator Membership** in another. Refused when the origin Club would lose its **Last Coordinator**.
_Avoid_: “Move account”; leaving the User in both Clubs (that is another Operator Membership); an invitation the User must accept.

**User deletion**:
A **Super Admin** removes the **User** and every **Membership**. Refused when the User is a Super Admin, and refused when any Club would lose its **Last Coordinator**. A linked **Player** stays on the roster; only the login link is cleared.
_Avoid_: **Membership Revocation**; deleting a Player; a Coordinator deleting a User.

**Playing Position**:
Optional specific role on a **Player**: POR, DFC, LD, LI, MCD, MC, MCO, ED, EI, or DC. Identity on the **Streak Cromo** only — not a rating, attribute, or selection rule.
_Avoid_: FUT-style attributes; treating missing position as an error.

**Session**:
A scheduled **Team** event (training, match, recovery, or other) on a civil calendar day in the team’s timezone. May apply to the whole Team or a subset of **Players**.
_Avoid_: Auth/login “session”; using Session as a synonym for **DailyEntry**; treating a cancelled Session as an expected streak day.

**DailyEntry**:
One wellness record for a **Player** on a given calendar day within a **Season**; at most one row per player and date. It is the *answer* to the **Questionnaire Version** that was **live** when the Player submitted (PRE-session, POST-session, or both — distinct fill moments, not two DailyEntries). Staff **Team** history still includes past rows after the **Player** is archived.
_Avoid_: “Diary”; treating archive as deletion; modelling PRE and POST as separate DailyEntries; mixing answers from two **Questionnaire Versions** in one list, card set, or CSV.

**Check-in Questionnaire**:
The Team-owned pair of check-in forms: a **Pre-session form** and a **Post-session form**. Short and long are **Presets** (seeds), not distinct schemas. One questionnaire per **Team**. Questions (not **Exercise**s) are assigned to one form, the other, or both.
_Avoid_: “Parche”; hardcoded short vs long as different data models; a Club-wide form in this wave; calling a question an Exercise.

**Pre-session form**:
The before-Session half of a **Check-in Questionnaire**. Product defaults place recovery, energy, soreness, sleep hours, and sleep quality here. Staff may move, omit, or duplicate items onto the **Post-session form**. If a Version’s Pre-session form has no questions, that fill moment is not owed.
_Avoid_: Treating PRE as a second DailyEntry.

**Post-session form**:
The after-Session half of a **Check-in Questionnaire**. Product defaults place RPE and optional duration here. Same flexibility as the **Pre-session form**. Empty ⇒ that fill moment is not owed.
_Avoid_: Treating POST as a second DailyEntry.

**Questionnaire Version**:
An immutable published snapshot of **both** forms of a **Check-in Questionnaire**. Exactly one Version is **live**. Publishing creates a new Version (even if only one form changed); abandoning an unpublished edit discards it (no draft entity). Staff cannot reactivate an old Version as live. Historical **DailyEntry** rows stay bound to the Version they were submitted against. A live Version has at least one question on at least one form.
_Avoid_: Mutating a published Version; rewriting history; parallel live Versions; versioning the two forms independently.

**Preset**:
Product-defined starting configuration of a **Check-in Questionnaire** (short may omit some **WellnessMetric**s; long is the full opinionated set). Customizing and publishing yields a **Questionnaire Version**, not a third schema.
_Avoid_: Treating Preset as a runtime mode the Player picks each day.

**Custom Question**:
A staff-authored item on a **Check-in Questionnaire** that is not a **WellnessMetric**. It may sit on the **Pre-session form**, the **Post-session form**, or both (same identity, two answers that day). Answers accumulate and export (CSV per Version). They do not feed **PlayerDailyStats** / load calculations.
_Avoid_: Calling a **WellnessMetric** “custom”; binding Custom Questions into ACWR / care-alert math; treating a duplicate placement as a second question id.

**WellnessMetric**:
A product-opinionated check-in measure used for load, care alerts, limits, and future charts (recovery, energy, soreness, sleep hours, sleep quality, RPE, and optional duration). Default forms: first five on the **Pre-session form**; RPE and duration on the **Post-session form**. Staff may move, omit, or place the same metric on both forms. Both answers are stored. Load/care use the default-form value if present; otherwise the only placement; a second placement is CSV-only. If omitted from both, that day’s dependent calculations are skipped (gap, not invented).
_Avoid_: Treating every form field as a WellnessMetric; filling omitted metrics from a previous day; mixing the extra duplicate into load.

**PlayerDailyStats**:
Daily aggregated load and risk metrics for a player within a season (e.g. acute/chronic loads, ratios). Feeds player-level views on the staff **Carga** surface.
_Avoid_: “Stats” without player, day, and season context; naming the staff nav tab “Estadísticas” — product UI label is **Carga**; using these per-player sums in **Carga interna** or its export (**Player daily load**, **Team daily load**, **Acute team load**, **Chronic team load**, **A:C**).

**Carga**:
Staff product surface (Spanish UI) for interactive load insight. The sidebar splits it into **Carga interna** (RPE × minutes) and **Carga externa** (announced, not open yet). Carga interna compares every **Player** with the team for one **Microcycle** at a time. Primary destination for load analysis; CSV export is an escape hatch, not the main job.
_Avoid_: Calling this surface “Estadísticas”; treating export-to-Excel as the intended load workflow.

**Match Day**:
Football calendar anchor for planning: the competition day (**MD**) and relative training days (**MD-1**, **MD-2**, …). In **Carga** the labels sit on the Monday–Sunday week: each match is **MD**, the next day is **MD+1**, and later days count down toward the next match. A Monday–Sunday week that contains no match shows the weekday only.
_Avoid_: Generic “D-day” without the Match Day / MD±n vocabulary when the UI is match-centric; regrouping the **Microcycle** itself around the match; carrying MD±n onto a week with no match.

**Microcycle**:
A Monday–Sunday calendar week used to lay out load in **Carga**. **Microcycle** 1 is the first Monday–Sunday of preseason. A detail shows all seven days, with **Match Day** labels, including days with no session and days before activity starts midweek.
_Avoid_: A variable-length span from one match to the next; dropping empty days from a detail; starting a microcycle on a day other than Monday.

**Shared session minutes**:
The team minutes of a non-match **Session** (training, recovery, or other). Every **Player** on that Session is credited these minutes unless staff recorded an exception for that Player, for example because the Player left early. An exception wins in that Player’s sRPE; a value equal to the team minutes is not an exception. Team minutes and exceptions are edited in the session sheet, with ±1 and ±5 steps and an exact typed value. Unset means not logged.
_Avoid_: An exception that only repeats the team minutes; check-in duration; **Minutes played**.

**Match lineup**:
The starters and the bench for one match **Session**, laid out on one of seven formations: 4-4-2, 4-3-3, 4-2-3-1, 3-5-2, 5-3-2, 5-4-1, or 3-4-3. Each **Team** has a default formation, set in team settings. A match with no saved lineup opens on that default, with the starters and bench of the previous match; a formation changed for one match is not carried to the next. Changing the default does not alter saved lineups. Switching formation on a match keeps the same starters and bench; only the shape changes. The stored order of the starters is their place in the shape, from the goalkeeper forward, left to right. There is no library of named lineups. Bench players stay at 0 **Minutes played** until a **Substitution** brings them on. **Minutes played** are not entered by hand.
_Avoid_: A free list of minutes per player; rebuilding the XI from scratch every match when the previous one still applies; treating the bench as full-match minutes; a custom-drawn formation.

**Substitution**:
One change in a match: a player leaves and, unless it is a sending-off, another enters at a minute from 1 to 90. A sending-off is an exit with no entry; that player’s **Minutes played** stop at that minute and nobody receives the rest. Only a **Player** on the pitch can leave, and only a bench **Player** who has not yet come on can enter. **Minutes played** are derived from these events.
_Avoid_: Typing the resulting minutes instead of the minute of the change; forcing a replacement on a sending-off; a change after minute 90.

**Minutes played**:
A **Player**’s time on the pitch in one match **Session**, derived from the **Match lineup** and each **Substitution**. Open play runs to minute 90. A player still on the pitch at minute 90 is credited five more minutes, so a full appearance is 95. A player who leaves at minute 90 is credited 90. Distinct from **Shared session minutes** and from check-in duration. A training exception to the **Shared session minutes** is not **Minutes played** and does not count toward match minutes.
_Avoid_: Typing each player’s match minutes by hand; using the player’s check-in duration as match minutes; per-half stoppage; extra time.

**Full match length**:
95 minutes for every match (`FULL_MATCH_LENGTH_DEFAULT` in `packages/database/session-minutes.ts`). Staff do not mark stoppage or extra time. Unused `extraTime` and `stoppage*` columns may remain on **Match lineup**; they do not change this length.
_Avoid_: A length taken from marked stoppage; extra time; a flat 90.

**External load**:
The GPS recording of each **Player** on one **Session**, imported by staff from a Catapult One CSV; Catapult is the only provider. Staff confirm which CSV name is which **Player** before anything is stored, and a new import replaces the previous one for that **Session**. Per-minute rates use minutes played or trained (**Minutes played**, or the team minutes and exceptions of a non-match **Session**, corrected by staff at import), never the recording duration. The two halves in the file are the halves of each **Player**’s recording, not the halves of a match. Heart rate is not stored or shown. The file does not include the speed zone thresholds, so the product shows zone numbers and no thresholds.
_Avoid_: Using the CSV duration as minutes; reading the recording halves as match halves; inventing speed thresholds; mixing **External load** into ACWR or **Team daily load**.

**Team day minutes**:
The single duration for a civil day used when computing that day’s **Team daily load**. On a training-only day it is that Session’s **Shared session minutes** (80 when not logged); per-player exceptions do not change it. On a day with one or more matches it is 95 per match, even if that day also has a training Session. It is not a third number staff type in, and it is not the mean of **Minutes played**.
_Avoid_: Minutes played; per-player duration; a separate staff field beside the training duration; summing training and match on the same civil day.

**Team daily load**:
That civil day’s team load: the mean RPE of players who reported an RPE above 0, multiplied by the **Team day minutes**. A reported 0 means the player did not train and stays out of the mean. A civil day with no RPE above 0 is 0.
_Avoid_: Player sRPE; **PlayerDailyStats** acute load; omitting a rest day from the mean.

**Player daily load**:
A **Player**’s reported RPE multiplied by that Player’s own minutes for the civil day: **Minutes played** in a match, the training exception when there is one, otherwise the **Team day minutes**. A Player reports one RPE per civil day, so two sessions on one day are one observation with their minutes added. On a day with no Session the check-in duration applies. A day with no reported RPE has no load; it is not 0.
_Avoid_: Treating a missing report as 0; splitting one RPE between two sessions; **Team day minutes** for a Player who has their own.

**Microcycle load**:
The sum of the daily loads of one **Microcycle**, for a **Player** (**Player daily load**) or for the team (**Team daily load**). Its mean and its population standard deviation use the same daily series: each reported day, plus 0 for each day with no Session. Days without a report and days still to come stay out of the series.
_Avoid_: A fixed number of sessions as divisor; a mean of training days only; averaging the Players’ results to get the team’s.

**IM**:
Monotony index of a **Microcycle**: mean daily load divided by its standard deviation. It needs at least two reported days and a deviation above 0; otherwise it is not calculable, and neither are **IFA** and the **Load level**.
_Avoid_: Showing infinity or a green level when it is not calculable.

**IFA**:
**Microcycle load** multiplied by **IM**.
_Avoid_: Averaging the Players’ IFA to get the team’s.

**Load level**:
The traffic light in the shirt-number square of **Carga interna**. It takes the highest level that either index reaches, before rounding: red from **IM** 2.5 or **IFA** 6000, orange from 2 or 4500, yellow from 1.5 or 3000, green below both.
_Avoid_: Confusing it with **RiskLevel** on **PlayerDailyStats**; color without its text.

**Acute team load**:
The mean of **Team daily load** over the last 7 civil days in the **Carga** export, counting a rest day as 0.
_Avoid_: The per-player acute sum on **PlayerDailyStats**; a mean of training days only.

**Chronic team load**:
The mean of **Team daily load** over the last 28 civil days in the **Carga** export (fewer days only while that window is still filling), counting a rest day as 0.
_Avoid_: The per-player chronic figure on **PlayerDailyStats** (a sum divided by 4); a mean of training days only.

**A:C**:
**Acute team load** divided by **Chronic team load** in the **Carga** export. Below 0.8 is under-stimulus, 0.8–1.3 is the **Sweet spot**, 1.3–1.5 is the transition zone, and above 1.5 is the danger zone. **Carga interna** does not show it on screen.
_Avoid_: Calling this the per-player ACWR on **PlayerDailyStats** without saying which one; treating 1.25 as the top of the sweet spot.

**PushSubscription**:
One device of one **Player** that receives session reminders through the browser. A **Player** may have several. Enabling a shared device for another **Player** moves it. Turning a device off removes only that device; an opted-in **Player** becomes opted out only when no device is left. A device the push provider reports as gone is deleted without changing consent.
_Avoid_: Treating it as the same thing as the player’s public access token—they are different mechanisms.

**Exercise**:
A training drill definition stored on a **Club** or in the system catalog (`isSystem`). The staff app does not list, create, edit, assign, or show exercises. **SessionExercise** rows stay in the database and are not rendered on a Session.
_Avoid_: Adding an exercise library, authoring form, or session exercise picker. Do not delete **Exercise** or **SessionExercise** tables to hide the feature.

**Age Band**:
Capability tier for player autonomy: **Assisted**, **Guided**, or **Independent**. Indicative ages and consent×band defaults are **staff-configurable policy defaults**, never fixed-only product constants.
_Avoid_: Hard-coding cutoffs as immutable product law; “teen app” as a separate product.

**Guardian**:
Adult helper and receive target for the **Parental Supervision Layer**. Helps or supervises — never the default daily operator of `apps/player`.
_Avoid_: “Parent portal,” “family mode,” or modelling Guardian as co-primary user of the player app.

**Assisted Check-in**:
Check-in mode for the **Assisted** **Age Band**: an adult is expected present; the **Player** still operates the flow. Routine **DailyEntry** submit is not gated on Guardian approval.

**Parental Supervision Layer**:
Separate see / receive / escalate capabilities for a **Guardian** — not a joint family co-app, and not soft-approval of routine **DailyEntry**. Guardian visibility is a **care slice** only (completion status, escalated flags, injury-relevant signals); not load ratios, staff notes, or peer comparison.

**Reminder Consent**:
Who opts in for Player reminders and Guardian miss / **Care Alert** receives. Defaults vary by **Age Band** (Assisted / Guided / Independent youth below adult majority / Independent majority) and remain staff-configurable on the **Team**. Per-**Player** compact consent state is the ledger; **PushSubscription** is transport only.
_Avoid_: Treating subscription presence alone as the consent record.

**Anti-nag Policy**:
Caps, quiet hours, and invitational tone for automated reminders (e.g. at most one automated Player reminder and one staff re-nudge per expected check-in window). Miss reminders are not **Care Alerts**.

**Recoverable Streak**:
Season-scoped expected-day habit. An expected day is a civil day with a non-cancelled **Session** the **Player** is on and PRE/POST **DailyEntry** obligations. Increments on completed session-day obligations only. An unexcused miss no longer breaks to zero; after the extra civil day it subtracts 2 down to a floor of 0, except misses whose session day falls in the lifesaver week of 28 September–4 October 2026, which do not subtract. **Excused Absence** and an injury-exempt incomplete day freeze. Days with no such Session neither increment nor subtract. Never public shame boards. Attendance GPS is not the signal.
_Avoid_: “Streak punishment,” competitive adherence boards, calendar-consecutive days, or geo-based attendance as the streak signal.

**Streak Cromo**:
Player-facing identity card in `apps/player` that visually evolves with the **Recoverable Streak**. Shows staff-uploaded **Player** photo (calm silhouette when missing) and **Club** crest from `Club.logoUrl` only (omit when null; never **Team** logo). Optional **Playing Position** line when set. Portrait overprint shows the optional shirt (**dorsal**) as a hollow numeral (rank-stamp lab variant C treatment) when `Player.shirtNumber` is set. Footer ink seal (lab variant A) shows **Team streak rank** (`#1` = longest Recoverable Streak among non-archived teammates; omit when this Player’s streak is 0). Footer bottom-left shows **Team** name in cromo serif. Recoverable Streak count stays in the header racha pill and LOADZONE pill — not duplicated as a fire disc on the card. Material tier names (Bronce, Oro, Esmeralda, …) are not printed on the card; vivid per-tier chrome is player-local CSS — not a second staff / design-system brand hue. Foil recipes (never printed on the card, not Pokémon rarities): **plate** on Bronce and Plata (distinct plate pattern per those two tiers); **holo** on Oro, Platino, and Esmeralda (distinct holo pattern per those three); **spark** on Diamante only. The cromo reads as a physical card: rectangular outer **frame**, portrait in an arched window inside it. Foil on tilt lives on metallic chrome — outer frame, LOADZONE pill, and shirt overprint — not on the Team streak-rank seal (ink) and not as a holographic wash over the photo (portrait stays matte). A pointer **sleeve glare** (white beam / hotspot) may cross the whole card, including the portrait: that is specular light, not a foil recipe. Player name and **Team** name stay ink. Full cromo (Racha sheet overlay and today’s completion) uses modest 3D tilt plus pointer/touch foil; an ambient loop yields while tracking, then returns. Device tilt is opt-in from the Racha sheet and may continue on completion if already granted. The compact header pill is not a cromo and is not tracked. `prefers-reduced-motion`: static recipe paint only — no loop, pointer tracking, or gyro. When **Recoverable Streak** crosses a **CromoTier** threshold, today’s completion shows a short morph from the previous foil recipe to the new one (no material names). Opening Racha in that same completion visit may replay the morph once. `prefers-reduced-motion`: the new recipe with no morph. Football-identity teaser only — never claims real performance / health scoring. Distinct from staff Wellness Tarjetas / admin cromos. Empty **Playing Position** omits the line (no «Sin posición» placeholder).
_Avoid_: FUT-style attribute numbers; high-res export/share as the first habit surface; conflating with admin Team Wellness player cards; using Team logo as the crest source; putting the dorsal in the ink seal; foil on the rank seal; TCG rarity names (cosmos, secret rare, …) as foil-recipe names; treating the header racha pill as a foil surface; gyro without explicit Racha-sheet opt-in; pointer/gyro or ambient foil loops under `prefers-reduced-motion`; a full-card foil wash over the portrait (sleeve glare is not that wash); copying Pokémon card art or clip geometry; a foil celebration on every check-in; printing material tier names on the tier-up beat; replaying the morph on every Racha open.

**Playing Position**:
Optional specific football role on a **Player**: **POR**, **DFC**, **LD**, **LI**, **MCD**, **MC**, **MCO**, **ED**, **EI**, or **DC**. Staff set or clear it on create/edit; **Streak Cromo** shows that Spanish abbreviation only when set.
_Avoid_: Treating empty as a displayed «Sin posición» on the cromo; inventing per-slot pitch coordinates.

**Shirt number**:
Optional integer dorsal on a **Player** (`shirtNumber`, 1–99). Staff set or clear it on create/edit; **Streak Cromo** shows the portrait overprint with that number only when set. Not unique per Team in v1 (amateur squads may reuse numbers).
_Avoid_: Using the dorsal as the ink-seal numeral; treating empty as a «Sin dorsal» placeholder on the card.

**Session** (Team Session):
A scheduled team block (`TeamSession`: training / match / recovery / other) on a **Team**, with an absolute `startsAt` interpreted on civil days in the **Team** timezone. Racha sheet week chrome marks every non-cancelled Team Session that Monday–Sunday week (one mark per civil day; CANCELLED omitted). **Recoverable Streak** expected days stay player-applicable Sessions only — week marks are not DailyEntry done/miss.
_Avoid_: Painting check-in complete/miss on weekday letters; using CANCELLED Sessions as week marks; treating week chrome as the streak habit engine.

**Excused Absence**:
A day that freezes the **Recoverable Streak** (neither increments nor breaks). Exact staff vs Assisted Guardian-request workflow is deferred.

**Health Escalation**:
Care path for injury / care-relevant wellness signals, distinct from miss reminders and adherence nagging.

**Care Alert**:
Guardian-facing care-slice signal (injury / care-relevant). Never includes load ratios or ACWR-style staff metrics.
_Avoid_: Using Care Alerts as adherence spam; “FUT health score” or attendance GPS as care framing.

**BodyRegion**:
A named anatomical zone from LoadZone’s fixed injury catalog (with anatomical left/right in the id where needed), used to locate injuries on the staff body map. Optional free-text detail may refine a region; it does not create a new catalog entry.
_Avoid_: Freehand body-part strings as the primary location; medical coding systems (OSICS/ICD) as the catalog.

**Injury**:
A staff-authored official injury period for a **Player**, located on one or more **BodyRegion**s, with a required start date and optional inclusive end date. While active it drives `Player.status` `INJURED` and wellness check-in obligation exemption (voluntary **DailyEntry** still allowed).
_Avoid_: **InjuryReport** as the name of the official period; EMR “case”; treating player self-report as the official period.

**Pain Alert**:
A player-submitted intake signal (aviso) that something hurts — not an official **Injury**. Does not by itself set `INJURED` or exempt wellness; staff may promote it to an **Injury**.
_Avoid_: Calling a Pain Alert an injury period or “lesión oficial”.

**Physical Test**:
A fixed field measurement staff take on a **Player**: **CMJ**, 10 m sprint, 20 m sprint, horizontal jump, Course Navette (last completed stage), Yo-Yo IR1 (metres), Cooper (metres in 12 minutes), 30-15 IFT (final speed), Bangsbo sprint test (mean time), RSA (mean time), or body weight. Each has one unit, accepted range, and precision. Staff UI names the area **Tests**.
_Avoid_: **WellnessMetric** (a player-answered check-in item); team-defined custom tests as if they existed.

**Physical Test result**:
One to three attempts (jumps and single sprints take up to three, every other test takes one) per **Player**, **Physical Test**, and civil day, recorded by staff from a **Session** of that day that has the test marked. Its value is the mean of those attempts, derived and never stored. Saving again for that day replaces the attempts and clearing them removes the result. **Tests** only analyses results. Not **Season** scoped, not a **DailyEntry** or **WellnessMetric**, and it does not feed load.
_Avoid_: “Test session” as a stored entity; rankings or good/bad judgement of a value or its change; using the best attempt as the value.

**Planned Physical Test**:
A **Physical Test** staff mark on a **Session** so everyone knows when it will be taken. It is set from the Session or when creating a training. Players see it on that day’s Session. It is required to enter that day’s results from the Session and does not require any; a result still belongs to the civil day, taken from the Session.
_Avoid_: Storing a Session on **Physical Test results**; offering it on a match.

**Operational Baseline**:
The minimum state for a **Team** to use day-to-day wellness meaningfully: an active **Season** plus at least one **Player**. Creating **Club** and the first **Team** happens in hard onboarding before the staff shell. Without this baseline, Wellness is empty of usable day-to-day signal — not “broken,” but not yet a working workspace.
_Avoid_: Treating club logo, exercises, or sessions as blockers before Wellness can open; conflating hard onboarding (Club + Team) with post-shell setup.

**Recommended Setup**:
The unified first-run path staff should complete after hard onboarding — not a second hard gate. Product UI label: **Primeros pasos** (not English “Getting started” in the staff app). Four steps and completion predicates:

- **Club** logo — `Club` has branding logo set
- **Season** — any **Season** exists on any **Team** in the Club
- **Player** — any **Player** exists on any **Team** in the Club
- **Session** — any Session exists on any **Team** in the Club

Hard onboarding (Club + first **Team**) is outside this count. Completion is derived from those **Club facts**, not from whether the current User personally created the rows. Invited staff joining a Club that already satisfies Recommended Setup should not get a false empty-club tour.

Separately, any User may **minimize** or **dismiss** the guidance panel for that Club — minimize collapses it to a compact progress affordance (e.g. `Primeros pasos n/4` with brand emphasis); dismiss/hide-until-reopen is also allowed when they already know the product. The expanded panel lives in the staff **sidebar footer** (above the notifications / user block). Reopen after full completion (or after dismiss) lives under **Settings → Club**. When all Club-fact steps are complete, the expanded panel auto-hides. Dismissing or minimizing does **not** suppress contextual empty states on surfaces like Wellness while **Operational Baseline** facts are still missing.
_Avoid_: Calling Recommended Setup “onboarding” if that means the hard Club+Team gate; English “Getting started” as staff-facing copy; blocking Wellness until every Recommended Setup step is done; refusing a minimize / reopen path; treating panel dismiss as “staff needs no empty-state guidance.”; counting Club+Team creation inside the Primeros pasos steps; adding an Exercise step.


## Relationships

- A **User** may have many **Memberships** (each one Club + role). **Super Admin** is a User flag, not a Membership.
- A **Club** has many **Memberships** (Coordinators and Staff) and many **Teams** (and club-scoped exercises and other shared entities).
- A **Club** keeps at least one **Coordinator** once it has one (**Last Coordinator**). A new Club may have none until the first **Staff Invitation** is accepted or an **Operator Membership** is created.
- A **Staff Invitation** belongs to a **Club** and, when accepted, yields a **Membership** (all Teams) on an existing or new **User**. A **Super Admin** may instead create an **Operator Membership** on an existing User without an invitation.
- A **Membership Transfer** replaces one Membership with an **Operator Membership** in a different Club.
- **User deletion** removes that User and all of their Memberships. It never removes a Super Admin, and it never leaves a Club without a **Last Coordinator**.
- A **Team** belongs to a **Club** and has many **Seasons**, many **Players**, and many **Sessions**, and owns one **Check-in Questionnaire** (a **Pre-session form** and a **Post-session form**; many **Questionnaire Versions**, one live).
- A **Season** belongs to a **Team**; it groups that season’s **DailyEntry** and **PlayerDailyStats**.
- A **Player** belongs to a **Team**; has an optional **Playing Position** and optional shirt number; has zero or more **PushSubscription** rows and many **DailyEntry** and **PlayerDailyStats** rows (per season); has many **Injuries**.
- A **DailyEntry** belongs to a **Player**, a **Season**, and the **Questionnaire Version** it was submitted against; at most one record per (player, date).
- **PlayerDailyStats** belongs to a **Player** and a **Season**; summarises metrics per (player, date) within that season.
- **Age Band** policy is **postponed** (`AGE_BAND_POLICY_ENABLED` in `@repo/database/age-band-policy`): staff settings, player create/edit, and runtime resolution treat every Player as unassigned (no parental layer). Persistence (`dateOfBirth`, `ageBandOverride`, Club/Team JSON) remains; flip the flag to restore.
- **Reminder Consent** defaults live in `Team.reminderConsentPolicy` JSON (null → SPEC §5 package defaults); per-**Player** `reminderConsentState` gates push subscribe (see `@repo/database/reminder-consent`).
- A **Guardian** participates via the **Parental Supervision Layer** (care slice: see / receive / escalate) — not as co-operator of routine **DailyEntry** on `apps/player`.
- A **Recoverable Streak** and **Excused Absence** are scoped to expected check-ins within a **Season** for a **Player**; expected days come from **Sessions** that player is on, not from every **Session** on the Team.
- A **Streak Cromo** reflects that **Player**’s **Recoverable Streak** on the player check-in surface (photo, **Club** crest, optional **Playing Position**, optional shirt-number overprint, Team streak-rank seal, **Team** name); it is not a staff Wellness Tarjeta. The DD-05 lab (`prototype-dd-05`, variant C) reuses the same app-local component. Optional **Playing Position** (`Player.playingPosition`) feeds the cromo identity line only when set (see `@repo/database/playing-position`). Optional `Player.shirtNumber` feeds the portrait overprint only when set (see `@repo/database/shirt-number`). Team rank on the ink seal uses Recoverable Streak among non-archived teammates (`#1` = longest).
- A **Session** (Team Session) belongs to a **Team**; Racha week chrome uses all non-cancelled Sessions that civil week, while Recoverable Streak expected days use player-applicable Sessions only.
- An **Injury** belongs to a **Player** and associates to one or more **BodyRegion**s; a **Team** lists Injuries via its Players (Injury is not Season-scoped).
- A **Pain Alert** belongs to a **Player** and is triage input for staff; it is not an **Injury** until staff promotes it.
- A **Player** has many **Physical Test results**, at most one per (**Physical Test**, civil day); they are entered from a **Session** of that day with the test marked, belong to no **Season**, and are deleted with the **Player**. A **Session** has many **Planned Physical Tests**, at most one per kind.
- A **Team** reaches **Operational Baseline** when it has an active **Season** and at least one **Player**; Club + Team creation precedes that via hard onboarding.
- **Recommended Setup** completion comes from **Club facts**; User×Club stores expanded / minimized / dismissed panel chrome; panel chrome lives in the sidebar footer; reopen from **Settings → Club**.


## Example dialogue

> **Dev:** “If we archive the **Player**, do we still show their **DailyEntry** rows from the past **Season** on **Team** reports?”
> **Domain:** “Yes—a closed season is team history; I don’t want them to keep getting pushes—that’s **PushSubscription** and reminders, not deleting the club’s past.”

## Flagged ambiguities

- **Shared session minutes** vs **Minutes played** vs **Team day minutes**: a non-match Session has team minutes plus optional per-player exceptions, edited in the session sheet with ±1 and ±5 and an exact typed value. A match derives **Minutes played** from the **Match lineup** (starters and bench; bench at 0 until they enter) and each **Substitution** (a sending-off is an exit with no entry; changes are minutes 1–90). Anyone still on at minute 90 receives the five minutes that take a full appearance to 95. **Team day minutes** is the shared duration on a training-only day (80 when not logged) and 95 per match on any day that has a match; it ignores per-player exceptions. Rulings recorded 2026-10-15 and revised 2026-12-13: hand-typed match minutes stay until a lineup is saved; player sRPE uses Minutes played or Shared session minutes when present, otherwise check-in duration; two matches on one day sum to 190. Stoppage, extra time, and the minutes-prompt hour are not edited on the minutes screen. The prompt stays at the team default (20:00) until a later issue. Revised 2026-12-23: a training has team minutes plus optional per-player exceptions; the exception wins in player sRPE; **Team day minutes** keeps using the team minutes.
- **User** vs **Player**: a **User** is staff login (this wave); **Player** is the roster entity and may exist without a linked **User**. A Player who signs in with Google still has no User. Player/Guardian Users remain deferred.
- Public staff signup (first Coordinator creates a Club) is deferred. A person who is not yet a **User** joins only via **Staff Invitation**. A **Super Admin** may attach an existing User immediately (**Operator Membership**), including as the first Coordinator of a new Club. Operator bootstrap of Super Admin remains.
- **Guardian** auth/linkage and **Excused Absence** request workflow remain deferred product decisions — do not invent them here. Care-slice field allow-list: graduated in JES-49 (`GuardianCareSlice` in `@repo/database/care-alerts`; resolution under `.scratch/jes-49-care-allow-list/`).
- **Age Band** is postponed in product UI and `resolveAgeBandPolicy`; persistence fields remain for a later restore.
- **Session** subset vs whole-Team: a Session may list a subset of Players; Recoverable Streak uses only Sessions that Player is on. Player week chrome may still show all Team Sessions that week.
- **Preseason**: not a domain entity. Staff scope history with **Season** and calendar dates. Persistence may store an optional `preSeasonEnd` on **Season**; that is not product language and is not a filter object.
