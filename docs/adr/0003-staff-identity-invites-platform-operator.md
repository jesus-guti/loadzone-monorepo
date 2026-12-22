# Staff identity: invites, not self-signup; Super Admin is a platform operator

Narrowed by [ADR 0006](./0006-super-admin-operator-membership.md): a Super Admin may attach an existing User immediately. Coordinators still add people only by Staff Invitation. A person who is not yet a User still joins only by Staff Invitation.

The intended entry path for staff Users is **Staff Invitation**, with a one-time link to set a password and the operator exception in ADR 0006. There is no public staff sign-up and no temporary-password / `mustChangePassword` path. A Coordinator of that Club (or a Super Admin) invites Coordinator or Staff; accepting an invite on an existing email attaches another Membership (one User, many Clubs). Super Admin is a platform flag on User, not a Membership: they create Clubs, invite the first Coordinator, revoke/repair, and may change a User’s email, all inside the staff app without impersonating another session. The intended password recovery path uses a self-service reset link. The current action logs the reset handoff. Logged-in Users can change their password in settings. Public registration is disabled. Authenticated onboarding still offers club creation to users with no memberships, and whether to retain that path is an open product decision.

## Considered options

- **Self-signup or mixed onboarding now** — rejected until we sell Clubs; operator creates the Club and invites.
- **Temporary password + forced change** — rejected; the invite and reset links already choose the password.
- **Impersonation for support** — rejected; the operator acts on the Club, not inside someone else’s session.
- **Super Admin as implicit Coordinator of every Club** — rejected; platform axis stays separate from Membership.
