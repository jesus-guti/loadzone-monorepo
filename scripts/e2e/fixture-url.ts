export function requireFixtureUrl(name: "E2E_PLAYER_URL" | "E2E_STAFF_URL") {
  const url = URL.parse(process.env[name] ?? "");
  if (
    url &&
    (url.protocol === "http:" || url.protocol === "https:") &&
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
    url.href === `${url.origin}/`
  ) {
    return url.origin;
  }

  throw new Error(
    `Set ${name} to the HTTP(S) origin of a loopback server backed by disposable test data.`
  );
}
