export function optionalFormEntry(value: FormDataEntryValue | null) {
  return value === "" ? undefined : (value ?? undefined);
}
