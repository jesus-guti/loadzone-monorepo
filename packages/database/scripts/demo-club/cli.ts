/** Flag parsing and connection-hygiene helpers shared by the demo-club scripts. */

export class FlagError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FlagError";
  }
}

export type FlagKind = "boolean" | "string";
export type FlagValues = Record<string, string | boolean>;

export function parseFlags(
  argv: readonly string[],
  spec: Readonly<Record<string, FlagKind>>
): FlagValues {
  const values: FlagValues = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] ?? "";
    if (!arg.startsWith("--")) {
      throw new FlagError(`Unexpected argument: ${arg}`);
    }
    const [name = "", inline] = arg.slice(2).split("=", 2);
    const kind = spec[name];
    if (!kind) {
      throw new FlagError(`Unknown flag: --${name}`);
    }
    if (kind === "boolean") {
      values[name] = true;
      continue;
    }
    const value = inline ?? argv[index + 1];
    if (value === undefined || value.startsWith("--")) {
      throw new FlagError(`Flag --${name} needs a value.`);
    }
    values[name] = value;
    if (inline === undefined) {
      index += 1;
    }
  }
  return values;
}

/** Host (and port) only. Never echoes the user, password, path or query. */
export function databaseHost(connectionString: string): string {
  try {
    return new URL(connectionString).host;
  } catch {
    throw new FlagError("DATABASE_URL is not a valid URL.");
  }
}

export function requireDatabaseUrl(env: NodeJS.ProcessEnv): string {
  const value = env.DATABASE_URL?.trim();
  if (!value) {
    throw new FlagError("DATABASE_URL is not set in the environment.");
  }
  databaseHost(value);
  return value;
}

/** Strips the connection string and its credentials from text before printing. */
export function redactSecrets(text: string, connectionString: string): string {
  const secrets = [connectionString];
  try {
    const url = new URL(connectionString);
    secrets.push(url.username, url.password);
    secrets.push(decodeURIComponent(url.username));
    secrets.push(decodeURIComponent(url.password));
  } catch {
    // Not a URL: only the raw string is redacted.
  }
  let result = text;
  for (const secret of secrets) {
    if (secret.length >= 4) {
      result = result.replaceAll(secret, "[redacted]");
    }
  }
  return result;
}
