import { createHash } from "node:crypto";
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import type {
  Membership,
  Prisma,
  PrismaClient,
  StaffInvitation,
  User,
} from "../generated/client";
import {
  acceptStaffInvitation,
  attachOperatorMembership,
  cancelStaffInvitation,
  changeMembershipRole,
  changePassword,
  changeUserEmail,
  completePasswordReset,
  createClub,
  createClubWithFirstCoordinator,
  deleteStaffUser,
  issueStaffInvitation,
  listClubAccess,
  listOperableClubs,
  PASSWORD_RESET_TTL_MS,
  type PasswordResetTokenRow,
  peekStaffInvitation,
  requestPasswordReset,
  resendStaffInvitation,
  revokeMembership,
  STAFF_INVITATION_TTL_MS,
  type StaffIdentityClient,
  StaffIdentityError,
  staffCanInvite,
  transferMembership,
} from "../staff-identity";

it("accepts generated root and transaction clients", () => {
  expectTypeOf<PrismaClient>().toMatchTypeOf<StaffIdentityClient>();
  expectTypeOf<Prisma.TransactionClient>().toMatchTypeOf<StaffIdentityClient>();
});

type MemRow = Omit<Membership, "createdAt" | "updatedAt">;

type InviteRow = Omit<StaffInvitation, "updatedAt">;

function withDates<T>(row: T) {
  return { createdAt: FROZEN, updatedAt: FROZEN, ...row };
}

function sha256(raw: string): string {
  return createHash("sha256").update(raw, "utf8").digest("hex");
}

type ClubMem = { id: string; name: string; slug: string };
type UserMem = Pick<
  User,
  "id" | "email" | "name" | "passwordHash" | "platformRole"
>;

type PlayerMem = { id: string; userId: string | null; name: string };

function createMemoryDb(seed?: {
  clubs?: ClubMem[];
  users?: UserMem[];
  memberships?: MemRow[];
  invitations?: InviteRow[];
  passwordResetTokens?: PasswordResetTokenRow[];
  players?: PlayerMem[];
}): StaffIdentityClient & {
  $transaction<T>(work: (tx: StaffIdentityClient) => Promise<T>): Promise<T>;
  users: UserMem[];
  memberships: MemRow[];
  invitations: InviteRow[];
  clubs: ClubMem[];
  passwordResetTokens: PasswordResetTokenRow[];
  players: PlayerMem[];
} {
  const clubs = [...(seed?.clubs ?? [])];
  const users = [...(seed?.users ?? [])];
  const memberships = [...(seed?.memberships ?? [])];
  const invitations = [...(seed?.invitations ?? [])];
  const passwordResetTokens = [...(seed?.passwordResetTokens ?? [])];
  const players = [...(seed?.players ?? [])];
  let seq = 1;
  const nextId = (prefix: string): string => {
    const id = `${prefix}_${seq}`;
    seq += 1;
    return id;
  };

  const matches = (
    row: Record<string, unknown>,
    where: Record<string, unknown> | undefined
  ): boolean => {
    if (!where) {
      return true;
    }
    return Object.entries(where).every(([key, value]) => {
      if (value === undefined) {
        return true;
      }
      if (
        typeof value === "object" &&
        value !== null &&
        "in" in value &&
        Array.isArray(value.in)
      ) {
        return value.in.includes(row[key]);
      }
      return row[key] === value;
    });
  };

  function findFirst<T extends Record<string, unknown>>(
    rows: T[],
    where: Record<string, unknown>
  ) {
    const row = rows.find((item) => matches(item, where));
    return row ? withDates(row) : null;
  }

  const db: StaffIdentityClient & {
    $transaction<T>(work: (tx: StaffIdentityClient) => Promise<T>): Promise<T>;
    users: UserMem[];
    memberships: MemRow[];
    invitations: InviteRow[];
    clubs: ClubMem[];
    passwordResetTokens: PasswordResetTokenRow[];
    players: PlayerMem[];
  } = {
    $transaction: (work) => work(db),
    users,
    memberships,
    invitations,
    clubs,
    passwordResetTokens,
    players,
    club: {
      findUnique: async ({ where }) => {
        if ("id" in where && where.id) {
          return clubs.find((club) => club.id === where.id) ?? null;
        }
        if ("slug" in where && where.slug) {
          return clubs.find((club) => club.slug === where.slug) ?? null;
        }
        return null;
      },
      findMany: async () => clubs.map((club) => ({ ...club })),
      create: async ({ data }) => {
        const club: ClubMem = {
          id: nextId("club"),
          name: data.name,
          slug: data.slug,
        };
        clubs.push(club);
        return {
          ...withDates(club),
          logoUrl: null,
          primaryColor: null,
          secondaryColor: null,
          ageBandPolicy: null,
        };
      },
    },
    user: {
      findUnique: async ({ where }) => {
        if (where.id) {
          return users.find((user) => user.id === where.id) ?? null;
        }
        if (where.email) {
          return users.find((user) => user.email === where.email) ?? null;
        }
        return null;
      },
      create: async ({ data }) => {
        const user: UserMem = {
          id: nextId("user"),
          email: data.email,
          name: data.name ?? null,
          passwordHash: data.passwordHash,
          platformRole: "USER",
        };
        users.push(user);
        return user;
      },
      update: async ({ where, data }) => {
        const user = users.find((row) => row.id === where.id);
        if (!user) {
          throw new Error("missing user");
        }
        if (data.email !== undefined) {
          user.email = data.email;
        }
        if (data.passwordHash !== undefined) {
          user.passwordHash = data.passwordHash;
        }
        return { ...withDates(user), emailVerified: null, image: null };
      },
      delete: async ({ where }) => {
        const index = users.findIndex((row) => row.id === where.id);
        const user = users[index];
        if (!user || index < 0) {
          throw new Error("missing user");
        }
        users.splice(index, 1);
        for (let i = memberships.length - 1; i >= 0; i -= 1) {
          if (memberships[i]?.userId === user.id) {
            memberships.splice(i, 1);
          }
        }
        for (const player of players) {
          if (player.userId === user.id) {
            player.userId = null;
          }
        }
        return { ...withDates(user), emailVerified: null, image: null };
      },
    },
    membership: {
      findFirst: async ({ where }) => findFirst(memberships, where),
      findMany: async ({ where, include }: Prisma.MembershipFindManyArgs) =>
        memberships
          .filter((row) => matches(row, where))
          .map((row) => {
            const user =
              include && users.find((item) => item.id === row.userId);
            return {
              ...withDates(row),
              user: user
                ? {
                    email: user.email,
                    name: user.name,
                    platformRole: user.platformRole,
                  }
                : null,
            };
          }),
      create: async ({ data }) => {
        const row: MemRow = {
          id: nextId("mem"),
          userId: data.userId,
          clubId: data.clubId,
          role: data.role,
          hasAllTeams: data.hasAllTeams,
        };
        memberships.push(row);
        return withDates(row);
      },
      update: async ({ where, data }) => {
        const row = memberships.find((item) => item.id === where.id);
        if (!row) {
          throw new Error("missing membership");
        }
        Object.assign(row, data);
        return withDates(row);
      },
      delete: async ({ where }) => {
        const index = memberships.findIndex((item) => item.id === where.id);
        if (index < 0) {
          throw new Error("missing membership");
        }
        const [row] = memberships.splice(index, 1);
        if (!row) {
          throw new Error("missing membership");
        }
        return withDates(row);
      },
    },
    staffInvitation: {
      findFirst: async ({ where }) => findFirst(invitations, where),
      findMany: async ({ where }) =>
        invitations.filter((row) => matches(row, where)).map(withDates),
      create: async ({ data }) => {
        const row: InviteRow = {
          id: nextId("inv"),
          clubId: data.clubId,
          email: data.email,
          role: data.role,
          tokenHash: data.tokenHash,
          expiresAt: data.expiresAt,
          status: data.status,
          invitedById: data.invitedById,
          acceptedAt: null,
          createdAt: new Date(),
        };
        invitations.push(row);
        return withDates(row);
      },
      update: async ({ where, data }) => {
        const row = invitations.find((item) => item.id === where.id);
        if (!row) {
          throw new Error("missing invitation");
        }
        Object.assign(row, data);
        return withDates(row);
      },
    },
    passwordResetToken: {
      findFirst: async ({ where }) => findFirst(passwordResetTokens, where),
      findMany: async ({ where }) =>
        passwordResetTokens.filter((row) => matches(row, where)).map(withDates),
      create: async ({ data }) => {
        const row: PasswordResetTokenRow = {
          id: nextId("prt"),
          userId: data.userId,
          tokenHash: data.tokenHash,
          expiresAt: data.expiresAt,
          usedAt: null,
        };
        passwordResetTokens.push(row);
        return withDates(row);
      },
      update: async ({ where, data }) => {
        const row = passwordResetTokens.find((item) => item.id === where.id);
        if (!row) {
          throw new Error("missing reset token");
        }
        Object.assign(row, data);
        return withDates(row);
      },
    },
  };

  return db;
}

const FROZEN = new Date("2026-08-31T12:00:00.000Z");

function clockAt(date: Date) {
  return { now: () => date };
}

function acceptUrlForToken(raw: string): string {
  return `https://app.test/invite/${raw}`;
}

function seedClub() {
  return createMemoryDb({
    clubs: [
      { id: "club_a", name: "Atlético Norte", slug: "atletico-norte" },
      { id: "club_b", name: "Club Sur", slug: "club-sur" },
    ],
    users: [
      {
        id: "coord_a",
        email: "coord@a.test",
        name: "Coord A",
        passwordHash: "hash-coord",
        platformRole: "USER",
      },
      {
        id: "staff_a",
        email: "staff@a.test",
        name: "Staff A",
        passwordHash: "hash-staff",
        platformRole: "USER",
      },
      {
        id: "op_1",
        email: "op@loadzone.test",
        name: "Operador",
        passwordHash: "hash-op",
        platformRole: "SUPER_ADMIN",
      },
    ],
    memberships: [
      {
        id: "m_coord_a",
        userId: "coord_a",
        clubId: "club_a",
        role: "COORDINATOR",
        hasAllTeams: true,
      },
      {
        id: "m_staff_a",
        userId: "staff_a",
        clubId: "club_a",
        role: "STAFF",
        hasAllTeams: true,
      },
    ],
  });
}

describe("staffCanInvite", () => {
  it("is true only for COORDINATOR Membership", () => {
    expect(staffCanInvite("COORDINATOR")).toBe(true);
    expect(staffCanInvite("STAFF")).toBe(false);
    expect(staffCanInvite("PLAYER")).toBe(false);
  });
});

describe("issueStaffInvitation", () => {
  it("lets a Coordinator invite Staff and returns an email intent without creating a User", async () => {
    const db = seedClub();
    const result = await issueStaffInvitation(db, clockAt(FROZEN), {
      actorUserId: "coord_a",
      clubId: "club_a",
      email: "Nuevo@Club.Test",
      role: "STAFF",
      acceptUrlForToken,
      createToken: () => "raw-secret-1",
    });

    expect(result.rawToken).toBe("raw-secret-1");
    expect(result.emailIntent).toEqual({
      kind: "staff_invitation",
      to: "nuevo@club.test",
      clubName: "Atlético Norte",
      acceptUrl: "https://app.test/invite/raw-secret-1",
    });
    expect(
      db.users.filter((user) => user.email === "nuevo@club.test")
    ).toHaveLength(0);
    expect(db.invitations).toHaveLength(1);
    expect(db.invitations[0]?.tokenHash).not.toBe("raw-secret-1");
    expect(db.invitations[0]?.tokenHash).toBe(sha256("raw-secret-1"));
    expect(db.invitations[0]?.status).toBe("PENDING");
    expect(db.invitations[0]?.email).toBe("nuevo@club.test");
    expect(db.invitations[0]?.expiresAt).toEqual(
      new Date(FROZEN.getTime() + STAFF_INVITATION_TTL_MS)
    );
  });

  it("refuses Staff Membership on that Club", async () => {
    const db = seedClub();
    await expect(
      issueStaffInvitation(db, clockAt(FROZEN), {
        actorUserId: "staff_a",
        clubId: "club_a",
        email: "otro@club.test",
        role: "STAFF",
        acceptUrlForToken,
      })
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(db.invitations).toHaveLength(0);
  });

  it("refuses a Coordinator of a different Club", async () => {
    const db = seedClub();
    await expect(
      issueStaffInvitation(db, clockAt(FROZEN), {
        actorUserId: "coord_a",
        clubId: "club_b",
        email: "otro@club.test",
        role: "COORDINATOR",
        acceptUrlForToken,
      })
    ).rejects.toBeInstanceOf(StaffIdentityError);
  });

  it("refuses a second pending invite for the same Club and email", async () => {
    const db = seedClub();
    await issueStaffInvitation(db, clockAt(FROZEN), {
      actorUserId: "coord_a",
      clubId: "club_a",
      email: "dup@club.test",
      role: "STAFF",
      acceptUrlForToken,
      createToken: () => "t1",
    });
    await expect(
      issueStaffInvitation(db, clockAt(FROZEN), {
        actorUserId: "coord_a",
        clubId: "club_a",
        email: "dup@club.test",
        role: "COORDINATOR",
        acceptUrlForToken,
        createToken: () => "t2",
      })
    ).rejects.toMatchObject({ code: "PENDING_EXISTS" });
    expect(db.invitations).toHaveLength(1);
  });

  it("refuses inviting an email that already has a Membership on that Club", async () => {
    const db = seedClub();
    await expect(
      issueStaffInvitation(db, clockAt(FROZEN), {
        actorUserId: "coord_a",
        clubId: "club_a",
        email: "staff@a.test",
        role: "STAFF",
        acceptUrlForToken,
      })
    ).rejects.toMatchObject({ code: "MEMBERSHIP_EXISTS" });
  });
});

describe("acceptStaffInvitation", () => {
  it("creates a User with hashed password and a Membership with all Teams", async () => {
    const db = seedClub();
    const issued = await issueStaffInvitation(db, clockAt(FROZEN), {
      actorUserId: "coord_a",
      clubId: "club_a",
      email: "new@club.test",
      role: "STAFF",
      acceptUrlForToken,
      createToken: () => "accept-new",
    });
    const hashes: string[] = [];
    const result = await acceptStaffInvitation(db, clockAt(FROZEN), {
      rawToken: issued.rawToken,
      password: "password1",
      name: "Nueva",
      hashPassword: async (plain) => {
        hashes.push(plain);
        return `hashed:${plain}`;
      },
    });

    expect(result.createdUser).toBe(true);
    expect(hashes).toEqual(["password1"]);
    const user = db.users.find((row) => row.id === result.userId);
    expect(user?.email).toBe("new@club.test");
    expect(user?.passwordHash).toBe("hashed:password1");
    expect(user?.name).toBe("Nueva");
    const membership = db.memberships.find(
      (row) => row.id === result.membershipId
    );
    expect(membership).toMatchObject({
      userId: result.userId,
      clubId: "club_a",
      role: "STAFF",
      hasAllTeams: true,
    });
    expect(db.invitations[0]?.status).toBe("ACCEPTED");
  });

  it("attaches a Membership to an existing User without a second User or password change", async () => {
    const db = seedClub();
    db.users.push({
      id: "physio",
      email: "physio@club.test",
      name: "Fisio",
      passwordHash: "keep-me",
      platformRole: "USER",
    });
    const issued = await issueStaffInvitation(db, clockAt(FROZEN), {
      actorUserId: "coord_a",
      clubId: "club_a",
      email: "physio@club.test",
      role: "COORDINATOR",
      acceptUrlForToken,
      createToken: () => "accept-existing",
    });
    let hashCalls = 0;
    const result = await acceptStaffInvitation(db, clockAt(FROZEN), {
      rawToken: issued.rawToken,
      hashPassword: async () => {
        hashCalls += 1;
        return "should-not";
      },
    });

    expect(result.createdUser).toBe(false);
    expect(hashCalls).toBe(0);
    expect(
      db.users.filter((user) => user.email === "physio@club.test")
    ).toHaveLength(1);
    expect(db.users.find((user) => user.id === "physio")?.passwordHash).toBe(
      "keep-me"
    );
    expect(
      db.memberships.find(
        (row) => row.userId === "physio" && row.clubId === "club_a"
      )
    ).toMatchObject({ hasAllTeams: true, role: "COORDINATOR" });
  });

  it("lets the same User join a second Club (multi-club)", async () => {
    const db = seedClub();
    db.users.push({
      id: "coord_b",
      email: "coord@b.test",
      name: "Coord B",
      passwordHash: "hb",
      platformRole: "USER",
    });
    db.memberships.push({
      id: "m_coord_b",
      userId: "coord_b",
      clubId: "club_b",
      role: "COORDINATOR",
      hasAllTeams: true,
    });
    db.users.push({
      id: "shared",
      email: "shared@club.test",
      name: "Shared",
      passwordHash: "hs",
      platformRole: "USER",
    });
    const first = await issueStaffInvitation(db, clockAt(FROZEN), {
      actorUserId: "coord_a",
      clubId: "club_a",
      email: "shared@club.test",
      role: "STAFF",
      acceptUrlForToken,
      createToken: () => "club-a-token",
    });
    await acceptStaffInvitation(db, clockAt(FROZEN), {
      rawToken: first.rawToken,
      hashPassword: async (plain) => plain,
    });
    const second = await issueStaffInvitation(db, clockAt(FROZEN), {
      actorUserId: "coord_b",
      clubId: "club_b",
      email: "shared@club.test",
      role: "STAFF",
      acceptUrlForToken,
      createToken: () => "club-b-token",
    });
    await acceptStaffInvitation(db, clockAt(FROZEN), {
      rawToken: second.rawToken,
      hashPassword: async (plain) => plain,
    });

    expect(
      db.users.filter((user) => user.email === "shared@club.test")
    ).toHaveLength(1);
    expect(
      db.memberships.filter((row) => row.userId === "shared")
    ).toHaveLength(2);
  });

  it("refuses a duplicate Membership on the same Club", async () => {
    const db = seedClub();
    const issued = await issueStaffInvitation(db, clockAt(FROZEN), {
      actorUserId: "coord_a",
      clubId: "club_a",
      email: "staff@a.test",
      role: "COORDINATOR",
      acceptUrlForToken,
      createToken: () => "dup-mem",
    }).catch((error: StaffIdentityError) => error);
    expect(issued).toBeInstanceOf(StaffIdentityError);

    db.invitations.push({
      id: "forced",
      clubId: "club_a",
      email: "staff@a.test",
      role: "STAFF",
      tokenHash: sha256("dup-mem"),
      expiresAt: new Date(FROZEN.getTime() + STAFF_INVITATION_TTL_MS),
      status: "PENDING",
      invitedById: "coord_a",
      acceptedAt: null,
      createdAt: FROZEN,
    });
    await expect(
      acceptStaffInvitation(db, clockAt(FROZEN), {
        rawToken: "dup-mem",
        hashPassword: async (plain) => plain,
      })
    ).rejects.toMatchObject({ code: "MEMBERSHIP_EXISTS" });
  });

  it("refuses unknown, used, cancelled, and expired tokens", async () => {
    const db = seedClub();
    const issued = await issueStaffInvitation(db, clockAt(FROZEN), {
      actorUserId: "coord_a",
      clubId: "club_a",
      email: "one@club.test",
      role: "STAFF",
      acceptUrlForToken,
      createToken: () => "once",
    });
    await acceptStaffInvitation(db, clockAt(FROZEN), {
      rawToken: issued.rawToken,
      password: "password1",
      hashPassword: async (plain) => `h:${plain}`,
    });
    await expect(
      acceptStaffInvitation(db, clockAt(FROZEN), {
        rawToken: issued.rawToken,
        password: "password1",
        hashPassword: async (plain) => plain,
      })
    ).rejects.toMatchObject({ code: "INVITE_USED" });
    await expect(
      acceptStaffInvitation(db, clockAt(FROZEN), {
        rawToken: "unknown-token",
        password: "password1",
        hashPassword: async (plain) => plain,
      })
    ).rejects.toMatchObject({ code: "INVITE_NOT_FOUND" });

    const toCancel = await issueStaffInvitation(db, clockAt(FROZEN), {
      actorUserId: "coord_a",
      clubId: "club_a",
      email: "cancel@club.test",
      role: "STAFF",
      acceptUrlForToken,
      createToken: () => "cancel-me",
    });
    await cancelStaffInvitation(db, clockAt(FROZEN), {
      actorUserId: "coord_a",
      invitationId: toCancel.invitationId,
    });
    expect(
      db.invitations.find((row) => row.id === toCancel.invitationId)?.status
    ).toBe("CANCELLED");
    await expect(
      acceptStaffInvitation(db, clockAt(FROZEN), {
        rawToken: "cancel-me",
        password: "password1",
        hashPassword: async (plain) => plain,
      })
    ).rejects.toMatchObject({ code: "INVITE_CANCELLED" });

    const expiring = await issueStaffInvitation(db, clockAt(FROZEN), {
      actorUserId: "coord_a",
      clubId: "club_a",
      email: "exp@club.test",
      role: "STAFF",
      acceptUrlForToken,
      createToken: () => "will-expire",
    });
    const afterTtl = new Date(FROZEN.getTime() + STAFF_INVITATION_TTL_MS + 1);
    await expect(
      acceptStaffInvitation(db, clockAt(afterTtl), {
        rawToken: expiring.rawToken,
        password: "password1",
        hashPassword: async (plain) => plain,
      })
    ).rejects.toMatchObject({ code: "INVITE_EXPIRED" });
    expect(
      db.invitations.find((row) => row.id === expiring.invitationId)?.status
    ).toBe("EXPIRED");
  });

  it("accepts just before TTL and rejects a password shorter than 8", async () => {
    const db = seedClub();
    const issued = await issueStaffInvitation(db, clockAt(FROZEN), {
      actorUserId: "coord_a",
      clubId: "club_a",
      email: "ttl@club.test",
      role: "STAFF",
      acceptUrlForToken,
      createToken: () => "ttl-token",
    });
    await expect(
      acceptStaffInvitation(db, clockAt(FROZEN), {
        rawToken: issued.rawToken,
        password: "short",
        hashPassword: async (plain) => plain,
      })
    ).rejects.toMatchObject({ code: "INVALID_PASSWORD" });
    const justBefore = new Date(FROZEN.getTime() + STAFF_INVITATION_TTL_MS);
    const result = await acceptStaffInvitation(db, clockAt(justBefore), {
      rawToken: issued.rawToken,
      password: "password1",
      hashPassword: async (plain) => `h:${plain}`,
    });
    expect(result.createdUser).toBe(true);
  });
});

describe("resendStaffInvitation", () => {
  it("rotates the token so the previous raw token fails", async () => {
    const db = seedClub();
    const first = await issueStaffInvitation(db, clockAt(FROZEN), {
      actorUserId: "coord_a",
      clubId: "club_a",
      email: "resend@club.test",
      role: "STAFF",
      acceptUrlForToken,
      createToken: () => "old-token",
    });
    const resent = await resendStaffInvitation(db, clockAt(FROZEN), {
      actorUserId: "coord_a",
      invitationId: first.invitationId,
      acceptUrlForToken,
      createToken: () => "new-token",
    });
    expect(resent.emailIntent).toMatchObject({
      kind: "staff_invitation",
      to: "resend@club.test",
      acceptUrl: "https://app.test/invite/new-token",
    });
    await expect(
      acceptStaffInvitation(db, clockAt(FROZEN), {
        rawToken: "old-token",
        password: "password1",
        hashPassword: async (plain) => plain,
      })
    ).rejects.toMatchObject({ code: "INVITE_NOT_FOUND" });
    const accepted = await acceptStaffInvitation(db, clockAt(FROZEN), {
      rawToken: "new-token",
      password: "password1",
      hashPassword: async (plain) => `h:${plain}`,
    });
    expect(accepted.createdUser).toBe(true);
  });

  it("refuses resend of an expired invite", async () => {
    const db = seedClub();
    const issued = await issueStaffInvitation(db, clockAt(FROZEN), {
      actorUserId: "coord_a",
      clubId: "club_a",
      email: "late@club.test",
      role: "STAFF",
      acceptUrlForToken,
      createToken: () => "late",
    });
    const afterTtl = new Date(FROZEN.getTime() + STAFF_INVITATION_TTL_MS + 1);
    await expect(
      resendStaffInvitation(db, clockAt(afterTtl), {
        actorUserId: "coord_a",
        invitationId: issued.invitationId,
        acceptUrlForToken,
      })
    ).rejects.toMatchObject({ code: "INVITE_EXPIRED" });
  });
});

it("keeps staff invites after inviter deletion and rejects player invites", async () => {
  const db = seedClub();
  const invite = {
    clubId: "club_a",
    email: "pending@club.test",
    expiresAt: new Date(FROZEN.getTime() + STAFF_INVITATION_TTL_MS),
    status: "PENDING",
    invitedById: null,
    acceptedAt: null,
    createdAt: FROZEN,
  } as const;
  db.invitations.push(
    { ...invite, id: "staff", role: "STAFF", tokenHash: sha256("valid") },
    { ...invite, id: "player", role: "PLAYER", tokenHash: sha256("invalid") }
  );
  const access = await listClubAccess(db, {
    actor: { kind: "platform" },
    clubId: "club_a",
  });
  expect(access.pendingInvites.map((row) => row.id)).toEqual(["staff"]);
  expect(await peekStaffInvitation(db, clockAt(FROZEN), "valid")).toMatchObject(
    { ok: true, role: "STAFF" }
  );
  await expect(
    acceptStaffInvitation(db, clockAt(FROZEN), {
      rawToken: "invalid",
      password: "password1",
      hashPassword: async (plain) => plain,
    })
  ).rejects.toMatchObject({ code: "INVALID_ROLE" });
});

describe("peekStaffInvitation", () => {
  it("returns a Spanish error for invalid tokens without throwing", async () => {
    const db = seedClub();
    const peek = await peekStaffInvitation(db, clockAt(FROZEN), "nope");
    expect(peek).toEqual({
      ok: false,
      message: "Esta invitación no es válida.",
    });
  });
});

function resetUrlForToken(raw: string): string {
  return `https://app.test/reset-password/${raw}`;
}

describe("requestPasswordReset", () => {
  it("returns a reset email intent when the User exists", async () => {
    const db = seedClub();
    const result = await requestPasswordReset(db, clockAt(FROZEN), {
      email: "staff@a.test",
      resetUrlForToken,
      createToken: () => "reset-raw",
    });
    expect(result.emailIntent).toEqual({
      kind: "password_reset",
      to: "staff@a.test",
      resetUrl: "https://app.test/reset-password/reset-raw",
    });
    expect(db.passwordResetTokens).toHaveLength(1);
    expect(db.passwordResetTokens[0]?.tokenHash).toBe(sha256("reset-raw"));
    expect(db.passwordResetTokens[0]?.expiresAt).toEqual(
      new Date(FROZEN.getTime() + PASSWORD_RESET_TTL_MS)
    );
  });

  it("succeeds without an email intent when the User does not exist", async () => {
    const db = seedClub();
    const result = await requestPasswordReset(db, clockAt(FROZEN), {
      email: "nobody@a.test",
      resetUrlForToken,
    });
    expect(result).toEqual({ emailIntent: null });
    expect(db.passwordResetTokens).toHaveLength(0);
  });

  it("rotates unused tokens so only the latest link works", async () => {
    const db = seedClub();
    await requestPasswordReset(db, clockAt(FROZEN), {
      email: "staff@a.test",
      resetUrlForToken,
      createToken: () => "first",
    });
    await requestPasswordReset(db, clockAt(FROZEN), {
      email: "staff@a.test",
      resetUrlForToken,
      createToken: () => "second",
    });
    await expect(
      completePasswordReset(db, clockAt(FROZEN), {
        rawToken: "first",
        password: "newpass12",
        hashPassword: async (plain) => `h:${plain}`,
      })
    ).rejects.toMatchObject({ code: "RESET_USED" });
    const completed = await completePasswordReset(db, clockAt(FROZEN), {
      rawToken: "second",
      password: "newpass12",
      hashPassword: async (plain) => `h:${plain}`,
    });
    expect(completed.userId).toBe("staff_a");
    expect(db.users.find((user) => user.id === "staff_a")?.passwordHash).toBe(
      "h:newpass12"
    );
  });
});

describe("completePasswordReset", () => {
  it("refuses unknown, expired, and replayed tokens", async () => {
    const db = seedClub();
    const issued = await requestPasswordReset(db, clockAt(FROZEN), {
      email: "staff@a.test",
      resetUrlForToken,
      createToken: () => "live",
    });
    expect(issued.emailIntent).not.toBeNull();

    await expect(
      completePasswordReset(db, clockAt(FROZEN), {
        rawToken: "unknown",
        password: "newpass12",
        hashPassword: async (plain) => plain,
      })
    ).rejects.toMatchObject({ code: "RESET_NOT_FOUND" });

    const afterTtl = new Date(FROZEN.getTime() + PASSWORD_RESET_TTL_MS + 1);
    const expiring = await requestPasswordReset(db, clockAt(FROZEN), {
      email: "coord@a.test",
      resetUrlForToken,
      createToken: () => "stale",
    });
    expect(expiring.emailIntent).not.toBeNull();
    await expect(
      completePasswordReset(db, clockAt(afterTtl), {
        rawToken: "stale",
        password: "newpass12",
        hashPassword: async (plain) => plain,
      })
    ).rejects.toMatchObject({ code: "RESET_EXPIRED" });

    await completePasswordReset(db, clockAt(FROZEN), {
      rawToken: "live",
      password: "newpass12",
      hashPassword: async (plain) => `h:${plain}`,
    });
    await expect(
      completePasswordReset(db, clockAt(FROZEN), {
        rawToken: "live",
        password: "otherpass",
        hashPassword: async (plain) => plain,
      })
    ).rejects.toMatchObject({ code: "RESET_USED" });
  });
});

describe("changePassword", () => {
  it("updates the hash when the current password matches", async () => {
    const db = seedClub();
    const result = await changePassword(db, {
      userId: "staff_a",
      currentPassword: "old-secret",
      newPassword: "newpass12",
      verifyPassword: async (plain, hash) =>
        plain === "old-secret" && hash === "hash-staff",
      hashPassword: async (plain) => `h:${plain}`,
    });
    expect(result.userId).toBe("staff_a");
    expect(db.users.find((user) => user.id === "staff_a")?.passwordHash).toBe(
      "h:newpass12"
    );
  });

  it("refuses when the current password does not match", async () => {
    const db = seedClub();
    await expect(
      changePassword(db, {
        userId: "staff_a",
        currentPassword: "wrong",
        newPassword: "newpass12",
        verifyPassword: async () => false,
        hashPassword: async (plain) => plain,
      })
    ).rejects.toMatchObject({ code: "CURRENT_PASSWORD_INVALID" });
    expect(db.users.find((user) => user.id === "staff_a")?.passwordHash).toBe(
      "hash-staff"
    );
  });
});

describe("listClubAccess", () => {
  it("lists Club STAFF/COORDINATOR Memberships and pending invites for a Coordinator", async () => {
    const db = seedClub();
    await issueStaffInvitation(db, clockAt(FROZEN), {
      actorUserId: "coord_a",
      clubId: "club_a",
      email: "pending@club.test",
      role: "STAFF",
      acceptUrlForToken,
      createToken: () => "pending-token",
    });
    db.memberships.push({
      id: "m_player_a",
      userId: "staff_a",
      clubId: "club_a",
      role: "PLAYER",
      hasAllTeams: false,
    });

    const access = await listClubAccess(db, {
      actor: { kind: "coordinator", userId: "coord_a" },
      clubId: "club_a",
    });

    expect(access.members.map((row) => row.membershipId).sort()).toEqual([
      "m_coord_a",
      "m_staff_a",
    ]);
    expect(
      access.members.find((row) => row.membershipId === "m_staff_a")
    ).toMatchObject({
      userId: "staff_a",
      email: "staff@a.test",
      name: "Staff A",
      role: "STAFF",
    });
    expect(access.pendingInvites).toHaveLength(1);
    expect(access.pendingInvites[0]?.email).toBe("pending@club.test");
  });

  it("lists the same member fields with a fixed number of reads for 1 and 20 staff", async () => {
    const counts: number[] = [];
    for (const size of [1, 20]) {
      const expectedMembers = Array.from({ length: size }, (_, i) => ({
        membershipId: `membership-${i}`,
        userId: `staff-${i}`,
        email: `staff-${i}@a.test`,
        name: i === 0 ? null : `Staff ${i}`,
        role: "STAFF" as const,
        platformRole: i === 0 ? ("SUPER_ADMIN" as const) : ("USER" as const),
      }));
      const db = createMemoryDb({
        users: expectedMembers.map(({ userId, email, name, platformRole }) => ({
          id: userId,
          email,
          name,
          passwordHash: "private",
          platformRole,
        })),
        memberships: [
          ...expectedMembers.map(({ membershipId, userId, role }) => ({
            id: membershipId,
            userId,
            clubId: "club-a",
            role,
            hasAllTeams: false,
          })),
          {
            id: "missing-user",
            userId: "missing",
            clubId: "club-a",
            role: "STAFF",
            hasAllTeams: false,
          },
        ],
      });
      const reads = [
        vi.spyOn(db.membership, "findFirst"),
        vi.spyOn(db.membership, "findMany"),
        vi.spyOn(db.user, "findUnique"),
        vi.spyOn(db.staffInvitation, "findMany"),
      ];

      expect(
        await listClubAccess(db, {
          actor: { kind: "platform" },
          clubId: "club-a",
        })
      ).toEqual({ members: expectedMembers, pendingInvites: [] });
      counts.push(reads.reduce((sum, read) => sum + read.mock.calls.length, 0));
    }
    expect(counts).toEqual([2, 2]);
  });

  it("refuses Staff Membership", async () => {
    const db = seedClub();
    await expect(
      listClubAccess(db, {
        actor: { kind: "coordinator", userId: "staff_a" },
        clubId: "club_a",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("lets a platform actor list without a Club Membership", async () => {
    const db = seedClub();
    const access = await listClubAccess(db, {
      actor: { kind: "platform" },
      clubId: "club_a",
    });
    expect(access.members).toHaveLength(2);
  });
});

describe("revokeMembership", () => {
  it("deletes the Membership and leaves the User", async () => {
    const db = seedClub();
    const result = await revokeMembership(db, {
      actor: { kind: "coordinator", userId: "coord_a" },
      clubId: "club_a",
      membershipId: "m_staff_a",
    });
    expect(result).toEqual({ membershipId: "m_staff_a" });
    expect(
      db.memberships.find((row) => row.id === "m_staff_a")
    ).toBeUndefined();
    expect(db.users.find((row) => row.id === "staff_a")).toMatchObject({
      email: "staff@a.test",
    });
  });

  it("refuses Last Coordinator revoke", async () => {
    const db = seedClub();
    await expect(
      revokeMembership(db, {
        actor: { kind: "coordinator", userId: "coord_a" },
        clubId: "club_a",
        membershipId: "m_coord_a",
      })
    ).rejects.toMatchObject({ code: "LAST_COORDINATOR" });
    expect(db.memberships.find((row) => row.id === "m_coord_a")).toBeDefined();
  });

  it("allows self-revoke when another Coordinator remains", async () => {
    const db = seedClub();
    db.users.push({
      id: "coord_2",
      email: "coord2@a.test",
      name: "Coord 2",
      passwordHash: "h2",
      platformRole: "USER",
    });
    db.memberships.push({
      id: "m_coord_2",
      userId: "coord_2",
      clubId: "club_a",
      role: "COORDINATOR",
      hasAllTeams: true,
    });
    await revokeMembership(db, {
      actor: { kind: "coordinator", userId: "coord_a" },
      clubId: "club_a",
      membershipId: "m_coord_a",
    });
    expect(
      db.memberships.find((row) => row.id === "m_coord_a")
    ).toBeUndefined();
    expect(db.memberships.find((row) => row.id === "m_coord_2")).toBeDefined();
  });

  it("refuses Staff callers", async () => {
    const db = seedClub();
    await expect(
      revokeMembership(db, {
        actor: { kind: "coordinator", userId: "staff_a" },
        clubId: "club_a",
        membershipId: "m_staff_a",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.memberships.find((row) => row.id === "m_staff_a")).toBeDefined();
  });
});

describe("changeMembershipRole", () => {
  it("promotes Staff to Coordinator in place", async () => {
    const db = seedClub();
    const result = await changeMembershipRole(db, {
      actor: { kind: "coordinator", userId: "coord_a" },
      clubId: "club_a",
      membershipId: "m_staff_a",
      role: "COORDINATOR",
    });
    expect(result).toEqual({ membershipId: "m_staff_a", role: "COORDINATOR" });
    expect(db.memberships.find((row) => row.id === "m_staff_a")?.role).toBe(
      "COORDINATOR"
    );
  });

  it("refuses Last Coordinator demote", async () => {
    const db = seedClub();
    await expect(
      changeMembershipRole(db, {
        actor: { kind: "coordinator", userId: "coord_a" },
        clubId: "club_a",
        membershipId: "m_coord_a",
        role: "STAFF",
      })
    ).rejects.toMatchObject({ code: "LAST_COORDINATOR" });
    expect(db.memberships.find((row) => row.id === "m_coord_a")?.role).toBe(
      "COORDINATOR"
    );
  });

  it("demotes a Coordinator when another remains", async () => {
    const db = seedClub();
    db.users.push({
      id: "coord_2",
      email: "coord2@a.test",
      name: "Coord 2",
      passwordHash: "h2",
      platformRole: "USER",
    });
    db.memberships.push({
      id: "m_coord_2",
      userId: "coord_2",
      clubId: "club_a",
      role: "COORDINATOR",
      hasAllTeams: true,
    });
    const result = await changeMembershipRole(db, {
      actor: { kind: "coordinator", userId: "coord_a" },
      clubId: "club_a",
      membershipId: "m_coord_2",
      role: "STAFF",
    });
    expect(result.role).toBe("STAFF");
    expect(db.memberships.find((row) => row.id === "m_coord_2")?.role).toBe(
      "STAFF"
    );
    expect(db.memberships.find((row) => row.id === "m_coord_a")?.role).toBe(
      "COORDINATOR"
    );
  });

  it("refuses Staff callers", async () => {
    const db = seedClub();
    await expect(
      changeMembershipRole(db, {
        actor: { kind: "coordinator", userId: "staff_a" },
        clubId: "club_a",
        membershipId: "m_staff_a",
        role: "COORDINATOR",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("createClub", () => {
  it("lets a platform actor create a Club with name and slug and no Membership", async () => {
    const db = seedClub();
    const membershipCount = db.memberships.length;
    const result = await createClub(db, {
      actor: { kind: "platform" },
      name: "Nuevo Club",
      slug: "nuevo-club",
    });
    expect(result).toMatchObject({
      name: "Nuevo Club",
      slug: "nuevo-club",
    });
    expect(db.clubs.find((club) => club.slug === "nuevo-club")).toBeDefined();
    expect(db.memberships).toHaveLength(membershipCount);
  });

  it("refuses a Coordinator actor", async () => {
    const db = seedClub();
    await expect(
      createClub(db, {
        actor: { kind: "coordinator", userId: "coord_a" },
        name: "Otro",
        slug: "otro-club",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.clubs.find((club) => club.slug === "otro-club")).toBeUndefined();
  });

  it("refuses a duplicate slug", async () => {
    const db = seedClub();
    await expect(
      createClub(db, {
        actor: { kind: "platform" },
        name: "Copia",
        slug: "atletico-norte",
      })
    ).rejects.toMatchObject({ code: "SLUG_TAKEN" });
  });
});

describe("platform actor member operations", () => {
  it("invites the first Coordinator into a Club with no Memberships", async () => {
    const db = seedClub();
    const created = await createClub(db, {
      actor: { kind: "platform" },
      name: "Vacío",
      slug: "vacio",
    });
    const issued = await issueStaffInvitation(db, clockAt(FROZEN), {
      actorUserId: "op_1",
      actor: { kind: "platform" },
      clubId: created.id,
      email: "first@vacio.test",
      role: "COORDINATOR",
      acceptUrlForToken,
      createToken: () => "first-coord",
    });
    expect(issued.emailIntent.to).toBe("first@vacio.test");
    expect(
      db.memberships.filter((row) => row.clubId === created.id)
    ).toHaveLength(0);
    const accepted = await acceptStaffInvitation(db, clockAt(FROZEN), {
      rawToken: "first-coord",
      password: "password1",
      hashPassword: async (plain) => `h:${plain}`,
    });
    expect(
      db.memberships.find((row) => row.id === accepted.membershipId)
    ).toMatchObject({
      clubId: created.id,
      role: "COORDINATOR",
      hasAllTeams: true,
    });
  });

  it("lists and revokes on a Club the operator does not belong to", async () => {
    const db = seedClub();
    const access = await listClubAccess(db, {
      actor: { kind: "platform" },
      clubId: "club_a",
    });
    expect(access.members).toHaveLength(2);
    await revokeMembership(db, {
      actor: { kind: "platform" },
      clubId: "club_a",
      membershipId: "m_staff_a",
    });
    expect(
      db.memberships.find((row) => row.id === "m_staff_a")
    ).toBeUndefined();
  });

  it("still refuses Last Coordinator revoke for a platform actor", async () => {
    const db = seedClub();
    await expect(
      revokeMembership(db, {
        actor: { kind: "platform" },
        clubId: "club_a",
        membershipId: "m_coord_a",
      })
    ).rejects.toMatchObject({ code: "LAST_COORDINATOR" });
  });

  it("lists every Club for a platform actor", async () => {
    const db = seedClub();
    const clubs = await listOperableClubs(db, { actor: { kind: "platform" } });
    expect(clubs.map((club) => club.slug).sort()).toEqual([
      "atletico-norte",
      "club-sur",
    ]);
  });

  it("refuses listing Clubs for a Coordinator", async () => {
    const db = seedClub();
    await expect(
      listOperableClubs(db, {
        actor: { kind: "coordinator", userId: "coord_a" },
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("changeUserEmail", () => {
  it("stores a unique lowercase email", async () => {
    const db = seedClub();
    const result = await changeUserEmail(db, {
      actor: { kind: "platform" },
      userId: "staff_a",
      email: "Nuevo.Staff@A.Test",
    });
    expect(result).toEqual({ userId: "staff_a", email: "nuevo.staff@a.test" });
    expect(db.users.find((user) => user.id === "staff_a")?.email).toBe(
      "nuevo.staff@a.test"
    );
  });

  it("refuses an email already used by another User", async () => {
    const db = seedClub();
    await expect(
      changeUserEmail(db, {
        actor: { kind: "platform" },
        userId: "staff_a",
        email: "coord@a.test",
      })
    ).rejects.toMatchObject({ code: "EMAIL_TAKEN" });
    expect(db.users.find((user) => user.id === "staff_a")?.email).toBe(
      "staff@a.test"
    );
  });

  it("refuses a Coordinator actor", async () => {
    const db = seedClub();
    await expect(
      changeUserEmail(db, {
        actor: { kind: "coordinator", userId: "coord_a" },
        userId: "staff_a",
        email: "x@a.test",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("createClubWithFirstCoordinator", () => {
  it("issues a Coordinator invitation and does not create a User for a new email", async () => {
    const db = createMemoryDb();
    const result = await createClubWithFirstCoordinator(db, clockAt(FROZEN), {
      actor: { kind: "platform" },
      actorUserId: "operator",
      name: "Atlético Norte",
      email: "nuevo@club.test",
      acceptUrlForToken,
      createToken: () => "first-token",
    });
    expect(result.club.slug).toBe("atletico-norte");
    expect(result.membershipId).toBeNull();
    expect(result.invitation?.emailIntent.acceptUrl).toBe(
      "https://app.test/invite/first-token"
    );
    expect(db.users).toHaveLength(0);
    expect(db.invitations).toHaveLength(1);
    expect(db.invitations[0]).toMatchObject({
      role: "COORDINATOR",
      email: "nuevo@club.test",
      status: "PENDING",
    });
  });

  it("creates a Coordinator Membership and no invitation when the email already has a User", async () => {
    const db = createMemoryDb({
      users: [
        {
          id: "existing",
          email: "ya@club.test",
          name: "Ya",
          passwordHash: "hash",
          platformRole: "USER",
        },
      ],
      invitations: [
        {
          id: "old",
          clubId: "will-not-match",
          email: "ya@club.test",
          role: "STAFF",
          tokenHash: "hash",
          expiresAt: new Date("2026-09-07T12:00:00.000Z"),
          status: "PENDING",
          invitedById: "existing",
          acceptedAt: null,
          createdAt: FROZEN,
        },
      ],
    });
    const result = await createClubWithFirstCoordinator(db, clockAt(FROZEN), {
      actor: { kind: "platform" },
      actorUserId: "operator",
      name: "Club Sur",
      email: "YA@club.test",
      acceptUrlForToken,
    });
    expect(result.invitation).toBeNull();
    expect(db.users).toHaveLength(1);
    expect(db.memberships).toEqual([
      expect.objectContaining({
        userId: "existing",
        clubId: result.club.id,
        role: "COORDINATOR",
        hasAllTeams: true,
      }),
    ]);
    expect(
      db.invitations.filter((row) => row.status === "PENDING")
    ).toHaveLength(1);
  });

  it("appends -2 when the slug is taken", async () => {
    const db = createMemoryDb({
      clubs: [{ id: "taken", name: "Norte", slug: "norte" }],
    });
    const result = await createClubWithFirstCoordinator(db, clockAt(FROZEN), {
      actor: { kind: "platform" },
      actorUserId: "operator",
      name: "Norte",
      email: "nuevo@club.test",
      acceptUrlForToken,
      createToken: () => "tok",
    });
    expect(result.club.slug).toBe("norte-2");
  });

  it("refuses a Coordinator actor", async () => {
    const db = createMemoryDb();
    await expect(
      createClubWithFirstCoordinator(db, clockAt(FROZEN), {
        actor: { kind: "coordinator", userId: "coord" },
        actorUserId: "coord",
        name: "Norte",
        email: "nuevo@club.test",
        acceptUrlForToken,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("attachOperatorMembership", () => {
  it("creates a second Membership and refuses a duplicate Club", async () => {
    const db = seedClub();
    db.invitations.push({
      id: "pending_b",
      clubId: "club_b",
      email: "staff@a.test",
      role: "STAFF",
      tokenHash: sha256("pending-b"),
      expiresAt: new Date("2026-09-07T12:00:00.000Z"),
      status: "PENDING",
      invitedById: "coord_a",
      acceptedAt: null,
      createdAt: FROZEN,
    });
    const added = await attachOperatorMembership(db, {
      actor: { kind: "platform" },
      userId: "staff_a",
      clubId: "club_b",
      role: "COORDINATOR",
    });
    expect(
      db.memberships.find((row) => row.id === added.membershipId)
    ).toMatchObject({
      userId: "staff_a",
      clubId: "club_b",
      role: "COORDINATOR",
      hasAllTeams: true,
    });
    expect(
      db.memberships.filter((row) => row.userId === "staff_a")
    ).toHaveLength(2);
    expect(db.invitations[0]?.status).toBe("CANCELLED");
    await expect(
      attachOperatorMembership(db, {
        actor: { kind: "platform" },
        userId: "staff_a",
        clubId: "club_b",
        role: "STAFF",
      })
    ).rejects.toMatchObject({ code: "MEMBERSHIP_EXISTS" });
  });
});

describe("transferMembership", () => {
  const input = {
    actor: { kind: "platform" },
    membershipId: "m_staff_a",
    destinationClubId: "club_b",
    role: "STAFF",
  } as const;

  function transferDb() {
    const db = seedClub();
    let queue: Promise<unknown> = Promise.resolve();
    return Object.assign(db, {
      $transaction<T>(
        work: (tx: StaffIdentityClient) => Promise<T>,
        options?: { isolationLevel: "Serializable" }
      ) {
        const run = async () => {
          const before = structuredClone(db.memberships);
          try {
            return await work(db);
          } catch (error) {
            db.memberships.splice(0, db.memberships.length, ...before);
            throw error;
          }
        };
        if (options?.isolationLevel !== "Serializable") {
          return run();
        }
        const result = queue.then(run);
        queue = result.catch(() => null);
        return result;
      },
    });
  }

  it("rolls back a failed source delete and allows a clean retry", async () => {
    const db = transferDb();
    const clubs = () =>
      db.memberships
        .filter((row) => row.userId === "staff_a")
        .map((row) => row.clubId);
    const remove = db.membership.delete;
    db.membership.delete = async () => {
      expect(clubs()).toEqual(["club_a", "club_b"]);
      throw new Error("source delete failed");
    };
    await expect(transferMembership(db, input)).rejects.toThrow(
      "source delete failed"
    );
    expect.soft(clubs()).toEqual(["club_a"]);
    db.membership.delete = remove;
    await transferMembership(db, input);
    expect(clubs()).toEqual(["club_b"]);
  });

  it("preserves both existing memberships on a duplicate destination", async () => {
    const db = transferDb();
    db.memberships.push({
      id: "m_staff_b",
      clubId: "club_b",
      userId: "staff_a",
      role: "STAFF",
      hasAllTeams: true,
    });
    const before = structuredClone(db.memberships);
    await expect(transferMembership(db, input)).rejects.toMatchObject({
      code: "MEMBERSHIP_EXISTS",
    });
    expect(db.memberships).toEqual(before);
  });

  it("keeps a coordinator when both try to transfer concurrently", async () => {
    const db = transferDb();
    await db.membership.update({
      where: { id: "m_staff_a" },
      data: { role: "COORDINATOR" },
    });
    const results = await Promise.allSettled([
      transferMembership(db, input),
      transferMembership(db, { ...input, membershipId: "m_coord_a" }),
    ]);
    expect(results).toContainEqual({
      status: "rejected",
      reason: expect.objectContaining({ code: "LAST_COORDINATOR" }),
    });
    expect(
      db.memberships.filter(
        (row) => row.clubId === "club_a" && row.role === "COORDINATOR"
      )
    ).toHaveLength(1);
    expect(
      db.memberships.filter((row) => row.clubId === "club_b")
    ).toHaveLength(1);
  });

  it("moves one Membership and keeps the chosen destination role", async () => {
    const db = transferDb();
    const moved = await transferMembership(db, {
      actor: { kind: "platform" },
      membershipId: "m_staff_a",
      destinationClubId: "club_b",
      role: "COORDINATOR",
    });
    expect(
      db.memberships.find((row) => row.id === "m_staff_a")
    ).toBeUndefined();
    expect(
      db.memberships.find((row) => row.id === moved.membershipId)
    ).toMatchObject({
      userId: "staff_a",
      clubId: "club_b",
      role: "COORDINATOR",
      hasAllTeams: true,
    });
  });

  it("refuses when the origin would lose its Last Coordinator", async () => {
    const db = transferDb();
    await expect(
      transferMembership(db, {
        actor: { kind: "platform" },
        membershipId: "m_coord_a",
        destinationClubId: "club_b",
        role: "STAFF",
      })
    ).rejects.toMatchObject({ code: "LAST_COORDINATOR" });
    expect(db.memberships.find((row) => row.id === "m_coord_a")?.clubId).toBe(
      "club_a"
    );
  });

  it("refuses the same Club as destination", async () => {
    const db = transferDb();
    await expect(
      transferMembership(db, {
        actor: { kind: "platform" },
        membershipId: "m_staff_a",
        destinationClubId: "club_a",
        role: "STAFF",
      })
    ).rejects.toMatchObject({ code: "SAME_CLUB" });
  });
});

describe("deleteStaffUser", () => {
  it("removes the User and Memberships and unlinks a Player", async () => {
    const db = createMemoryDb({
      clubs: [
        { id: "club_a", name: "Atlético Norte", slug: "atletico-norte" },
        { id: "club_b", name: "Club Sur", slug: "club-sur" },
      ],
      users: [
        {
          id: "coord_a",
          email: "coord@a.test",
          name: "Coord A",
          passwordHash: "hash",
          platformRole: "USER",
        },
        {
          id: "staff_a",
          email: "staff@a.test",
          name: "Staff A",
          passwordHash: "hash",
          platformRole: "USER",
        },
      ],
      memberships: [
        {
          id: "m_coord_a",
          userId: "coord_a",
          clubId: "club_a",
          role: "COORDINATOR",
          hasAllTeams: true,
        },
        {
          id: "m_staff_a",
          userId: "staff_a",
          clubId: "club_a",
          role: "STAFF",
          hasAllTeams: true,
        },
      ],
      invitations: [
        {
          id: "pending_staff",
          clubId: "club_a",
          email: "staff@a.test",
          role: "STAFF",
          tokenHash: sha256("pending"),
          expiresAt: new Date("2026-09-07T12:00:00.000Z"),
          status: "PENDING",
          invitedById: "coord_a",
          acceptedAt: null,
          createdAt: FROZEN,
        },
      ],
      players: [{ id: "player_1", userId: "staff_a", name: "Jugador" }],
    });
    await deleteStaffUser(db, {
      actor: { kind: "platform" },
      userId: "staff_a",
    });
    expect(db.users.find((user) => user.id === "staff_a")).toBeUndefined();
    expect(
      db.memberships.find((row) => row.userId === "staff_a")
    ).toBeUndefined();
    expect(db.players).toEqual([
      { id: "player_1", userId: null, name: "Jugador" },
    ]);
    expect(db.invitations[0]?.status).toBe("CANCELLED");
  });

  it("refuses a Super Admin", async () => {
    const db = seedClub();
    const operator = db.users.find((user) => user.id === "coord_a");
    if (!operator) {
      throw new Error("missing user");
    }
    operator.platformRole = "SUPER_ADMIN";
    await expect(
      deleteStaffUser(db, { actor: { kind: "platform" }, userId: "coord_a" })
    ).rejects.toMatchObject({ code: "CANNOT_DELETE_SUPER_ADMIN" });
    expect(db.users.find((user) => user.id === "coord_a")).toBeDefined();
  });

  it("refuses when any Club would lose its Last Coordinator", async () => {
    const db = seedClub();
    await expect(
      deleteStaffUser(db, { actor: { kind: "platform" }, userId: "coord_a" })
    ).rejects.toMatchObject({ code: "LAST_COORDINATOR" });
    expect(db.users.find((user) => user.id === "coord_a")).toBeDefined();
    expect(db.memberships.find((row) => row.id === "m_coord_a")).toBeDefined();
  });

  it("refuses a Coordinator actor", async () => {
    const db = seedClub();
    await expect(
      deleteStaffUser(db, {
        actor: { kind: "coordinator", userId: "coord_a" },
        userId: "staff_a",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
