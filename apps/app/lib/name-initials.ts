const NAME_WORD = /\s+/;

export function nameInitials(name: string): string {
  return name
    .trim()
    .split(NAME_WORD)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
