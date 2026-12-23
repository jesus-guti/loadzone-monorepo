# Super Admin may attach an existing User without an invitation

Coordinators add staff through Staff Invitations. A Super Admin can attach an existing User immediately as the first Coordinator of a Club, as a member of another Club, or through a Membership Transfer. For a first Coordinator who has no User account, the operator creates the Club with a Staff Invitation and can copy the link to share it. The invitee chooses their own password.

Club creation and first-Coordinator setup commit together. Direct attachment creates the Membership and cancels any pending invitation for that Club and email in one transaction. A transfer commits the destination Membership, source removal, and cancellation of any matching pending destination invitation together.

The last-Coordinator guard rejects a demotion, revocation, transfer, or User deletion that would leave a Club without a Coordinator. PostgreSQL tests force two transfers to overlap and also race a transfer against a demotion. In each case one operation commits, one Coordinator remains, and retrying the rejected operation returns `LAST_COORDINATOR`. Operators can delete regular Users and their Memberships, subject to the guard. Super Admin users are protected from operator deletion.

## Considered options

- Require invitations for existing Users in the operator console. Direct attachment lets support restore access even when the User is unavailable to accept a link.
- Let operators set temporary passwords. New Users choose their own passwords using the invitation link.
- Let operators delete Super Admin users. The console protects those accounts to preserve platform access.
