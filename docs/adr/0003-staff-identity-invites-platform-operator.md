# Staff identity, invitations, and platform access

Staff join through a one-time Staff Invitation. A Coordinator can invite Staff or another Coordinator to their Club. A new User chooses a password when accepting. Acceptance for an existing User adds a Membership and keeps their password. Acceptance commits the User creation, when needed, the Membership, and the invitation status together. A failed status write rolls back acceptance so the link can be retried. Expired links record their expiry and return an error.

Public registration returns HTTP 403. Authenticated Users with zero Memberships can create a Club and its first Team at `/onboarding`. The action gives the User a Coordinator Membership with access to all Teams in the new Club. An action test shows that a later submission redirects after finding the Membership. Two overlapping submissions with distinct Club names can both create Clubs if both read zero Memberships before either write.

Wellness settings call `ensureLiveQuestionnaireVersion` to initialize a Team's questionnaire when it has no live Version. The default preset is `long`. In the PostgreSQL test, overlapping initial calls leave one live Version. A caller racing the initial insert can receive Prisma error `P2002`. A repeat call returns the stored live Version, even when given a different preset.

Super Admin is a platform role on the User. Operators manage Clubs and staff access from the staff app, including changing a User's email. [ADR 0006](./0006-super-admin-operator-membership.md) defines when they can attach an existing User directly and how the last-Coordinator guard works.

Staff and operators can copy invitation links and share them manually. Invitation email delivery has no transport. Password reset requests return the same success response for known and unknown emails. They can create a reset token for an eligible account, but the staff app has no reset email transport. Signed-in Users can change their password in settings.

## Considered options

- Public staff signup. Staff access starts with an invitation or the operator exception in ADR 0006.
- Temporary passwords with a forced change. Invitees choose their password during acceptance.
- Support impersonation. Operators use their own sessions.
- Implicit Coordinator access for operators. Platform roles and Club Memberships are separate.
