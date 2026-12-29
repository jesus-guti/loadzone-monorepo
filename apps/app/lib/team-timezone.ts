import { z } from "zod";

const invalidTimezone = "Zona horaria no válida";

export const teamTimezoneSchema = z
  .string({ error: invalidTimezone })
  .trim()
  .min(1, invalidTimezone)
  .max(100, invalidTimezone)
  .refine((timeZone) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone });
      return true;
    } catch {
      return false;
    }
  }, invalidTimezone);

export function resolveTeamTimeZone(timezone: string): string {
  const parsed = teamTimezoneSchema.safeParse(timezone);
  return parsed.success ? parsed.data : "Europe/Madrid";
}
