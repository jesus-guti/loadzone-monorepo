import { describe, expect, it } from "vitest";
import {
  databaseHost,
  FlagError,
  parseFlags,
  redactSecrets,
  requireDatabaseUrl,
} from "../scripts/demo-club/cli";

const SPEC = {
  "dry-run": "boolean",
  "credentials-file": "string",
} as const;
// Built at runtime so secret scanners do not read a fixture as a real
// connection string.
const URL_WITH_SECRETS = (() => {
  const url = new URL("postgresql://ep-cool-123.eu-west-2.aws.neon.tech/db");
  url.username = "demo_user";
  url.password = "s3cretPass";
  url.search = "sslmode=require";
  return url.toString();
})();

describe("parseFlags", () => {
  it("reads booleans and string values in both forms", () => {
    expect(
      parseFlags(["--dry-run", "--credentials-file", "a.txt"], SPEC)
    ).toEqual({
      "dry-run": true,
      "credentials-file": "a.txt",
    });
    expect(parseFlags(["--credentials-file=b.txt"], SPEC)).toEqual({
      "credentials-file": "b.txt",
    });
  });

  it("rejects unknown flags and missing values", () => {
    expect(() => parseFlags(["--nope"], SPEC)).toThrow(FlagError);
    expect(() => parseFlags(["--credentials-file"], SPEC)).toThrow(FlagError);
    expect(() => parseFlags(["stray"], SPEC)).toThrow(FlagError);
  });
});

describe("connection hygiene", () => {
  it("shows only the host", () => {
    expect(databaseHost(URL_WITH_SECRETS)).toBe(
      "ep-cool-123.eu-west-2.aws.neon.tech"
    );
  });

  it("does not echo a bad URL", () => {
    expect(() => databaseHost("not a url s3cretPass")).toThrow(
      "DATABASE_URL is not a valid URL."
    );
  });

  it("requires DATABASE_URL from the environment", () => {
    expect(() => requireDatabaseUrl({})).toThrow(FlagError);
    expect(requireDatabaseUrl({ DATABASE_URL: URL_WITH_SECRETS })).toBe(
      URL_WITH_SECRETS
    );
  });

  it("redacts the URL and its credentials from error text", () => {
    const text = `connect failed for ${URL_WITH_SECRETS} as demo_user with s3cretPass`;
    const clean = redactSecrets(text, URL_WITH_SECRETS);
    expect(clean).not.toContain("s3cretPass");
    expect(clean).not.toContain("demo_user");
    expect(clean).not.toContain("neon.tech/db");
  });
});
