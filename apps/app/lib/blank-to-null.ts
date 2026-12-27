export function blankToNull(
  value: FormDataEntryValue | null
): FormDataEntryValue | null | undefined {
  if (value === null) {
    return;
  }
  return typeof value === "string" && value.trim() === "" ? null : value;
}
