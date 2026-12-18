const NAME_WORD = /\s+/;

const COPIED_NAME_INITIALS =
  /\.split\(\s*(?:\/\\s\+\/|[A-Za-z0-9_]+)\s*\)[\s\S]{0,80}?\.slice\(\s*0\s*,\s*2\s*\)[\s\S]{0,80}?toUpperCase/g;

export const COPIED_NAME_INITIALS_ERROR =
  "Use nameInitials from @/lib/name-initials. Do not split a name, take two words, and uppercase the initials again.";

export function nameInitials(name: string): string {
  return name
    .trim()
    .split(NAME_WORD)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function copiedNameInitialsLines(source: string): readonly number[] {
  COPIED_NAME_INITIALS.lastIndex = 0;
  return [...source.matchAll(COPIED_NAME_INITIALS)].map((match) => {
    const start = match.index ?? 0;
    return source.slice(0, start).split("\n").length;
  });
}
