import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { PrismaClient } from "../generated/client";

const testDatabase = /^\/loadzone_test(?:_[a-z0-9_]+)?$/;
function fixture() {
  const raw = process.env.TEST_DATABASE_URL;
  if (!raw) {
    throw new Error(
      "Set TEST_DATABASE_URL to a disposable migrated local PostgreSQL database"
    );
  }
  const url = new URL(raw);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    url.hostname !== "127.0.0.1" ||
    !testDatabase.test(url.pathname) ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "TEST_DATABASE_URL must point to 127.0.0.1/loadzone_test or loadzone_test_<id> without options"
    );
  }
  for (const other of [
    process.env.DATABASE_URL,
    process.env.DIRECT_DATABASE_URL,
  ]) {
    if (other && new URL(other).pathname === url.pathname) {
      throw new Error("Use a separate test database");
    }
  }
  return new PrismaClient({
    adapter: new PrismaPg({
      host: url.hostname,
      port: Number(url.port || 5432),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: url.pathname.slice(1),
    }),
  });
}
const db = fixture();
beforeAll(async () => {
  const migrations = readdirSync("prisma/migrations", { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  const applied = await db.$queryRaw<
    { migration_name: string }[]
  >`SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
  const names = applied.map((row) => row.migration_name).sort();
  if (!names.length || names.join() !== migrations.sort().join()) {
    throw new Error(
      "Apply the repository migrations to the test database first"
    );
  }
  if (await db.club.count()) {
    throw new Error("Expected an empty disposable database");
  }
});
afterAll(() => db.$disconnect());

it("rolls back the first club insert when the second violates uniqueness", async ({
  onTestFinished,
}) => {
  const slug = randomUUID();
  onTestFinished(async () => {
    await db.club.deleteMany({ where: { slug } });
  });
  const data = { slug, name: "Rollback" };
  await expect(
    db.$transaction(async (tx) => {
      await tx.club.create({ data });
      await tx.club.create({ data });
    })
  ).rejects.toMatchObject({ code: "P2002" });
  expect(await db.club.count({ where: { slug } })).toBe(0);
});

it("allows only one concurrent writer to claim a pending club", async ({
  onTestFinished,
}) => {
  const slug = randomUUID();
  onTestFinished(async () => {
    await db.club.deleteMany({ where: { slug } });
  });
  await db.club.create({ data: { slug, name: "Pending" } });
  let ready = 0;
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  const claim = (name: string) =>
    db.$transaction(async (tx) => {
      const club = await tx.club.findUniqueOrThrow({ where: { slug } });
      expect(club.name).toBe("Pending");
      ready += 1;
      if (ready === 2) {
        release();
      }
      await barrier;
      const { count } = await tx.club.updateMany({
        where: { slug, name: "Pending" },
        data: { name },
      });
      return count ? name : null;
    });
  const results = await Promise.all([claim("First"), claim("Second")]);
  const saved = await db.club.findUniqueOrThrow({ where: { slug } });
  expect(results.filter(Boolean)).toEqual([saved.name]);
});
