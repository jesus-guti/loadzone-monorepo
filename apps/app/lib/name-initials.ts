const NAME_WORD = /\s+/;

export function nameInitials(name: string): string {
  return name
    .trim()
    .split(NAME_WORD)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function avatarInitials(
  name: string | null | undefined,
  email: string | null | undefined
): string {
  const letters = name ? nameInitials(name) : "";
  if (letters.length > 0) {
    return letters;
  }
  return email?.slice(0, 2).toUpperCase() ?? "U";
}
