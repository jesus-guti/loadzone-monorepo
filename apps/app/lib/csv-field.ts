const CSV_SPECIAL_CHARS_PATTERN = /[;"\r\n]/;

export const CSV_UTF8_BOM = "\uFEFF";

export function csvField(value: string): string {
  if (CSV_SPECIAL_CHARS_PATTERN.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

export function csvDocument(lines: readonly string[]): string {
  return `${CSV_UTF8_BOM}${lines.join("\r\n")}\r\n`;
}
