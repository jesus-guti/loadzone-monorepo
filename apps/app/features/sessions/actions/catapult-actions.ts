"use server";

import { database } from "@repo/database";
import {
  previewCatapultImport,
  replaceCatapultImport,
} from "@repo/database/external-load";
import {
  type CatapultRow,
  parseCatapultCsv,
} from "@repo/football-data/catapult";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentStaffContext } from "@/lib/auth-context";
import { formatYmd } from "@/lib/wall-clock";
import { SESSION_MINUTES_MAX, SESSION_MINUTES_MIN } from "../session-duration";

const INVALID_FILE =
  "Este archivo no es un CSV de Catapult válido. Exporta la sesión desde Catapult y elige ese archivo.";
const PREVIEW_FAILED = "No se pudo leer la importación. Vuelve a intentarlo.";
const IMPORT_FAILED =
  "No se pudo importar la carga externa. Vuelve a intentarlo.";
const NO_TEAM = "Equipo no encontrado";
const INVALID_DATA = "Datos no válidos";

const previewSchema = z.object({
  sessionId: z.string().min(1),
  csv: z.string(),
});

const importSchema = previewSchema.extend({
  players: z.array(
    z.object({
      csvName: z.string().min(1),
      playerId: z.string().min(1),
      minutesPlayed: z
        .number()
        .int()
        .min(SESSION_MINUTES_MIN)
        .max(SESSION_MINUTES_MAX),
    })
  ),
});

type DatabasePreview = NonNullable<
  Awaited<ReturnType<typeof previewCatapultImport>>
>;

export type CatapultPreview = Omit<DatabasePreview, "session"> & {
  readonly session: Pick<DatabasePreview["session"], "title" | "type"> & {
    readonly date: string;
  };
  readonly csv: { readonly title: string; readonly date: string };
};

type PreviewResult =
  | { success: true; preview: CatapultPreview }
  | { success: false; error: string };

type ImportResult = { success: true } | { success: false; error: string };

function readRows(csv: string): CatapultRow[] | null {
  try {
    return parseCatapultCsv(csv);
  } catch (cause) {
    console.error("parseCatapultCsv", cause);
    return null;
  }
}

export async function previewCatapult(
  input: z.infer<typeof previewSchema>
): Promise<PreviewResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!staffContext?.activeTeam) {
      return { success: false, error: NO_TEAM };
    }
    const parsed = previewSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: INVALID_DATA };
    }
    const rows = readRows(parsed.data.csv);
    if (!rows) {
      return { success: false, error: INVALID_FILE };
    }

    const preview = await previewCatapultImport(database, {
      teamId: staffContext.activeTeam.id,
      teamSessionId: parsed.data.sessionId,
      rows,
    });
    if (!preview) {
      return { success: false, error: "Sesión no encontrada." };
    }
    return {
      success: true,
      preview: {
        ...preview,
        session: {
          title: preview.session.title,
          type: preview.session.type,
          date: formatYmd(preview.session.startsAt),
        },
        csv: { title: rows[0].sessionTitle, date: rows[0].date },
      },
    };
  } catch (cause) {
    console.error("previewCatapult", cause);
    return { success: false, error: PREVIEW_FAILED };
  }
}

export async function importCatapult(
  input: z.infer<typeof importSchema>
): Promise<ImportResult> {
  try {
    const staffContext = await getCurrentStaffContext();
    if (!staffContext?.activeTeam) {
      return { success: false, error: NO_TEAM };
    }
    const parsed = importSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: INVALID_DATA };
    }
    const rows = readRows(parsed.data.csv);
    if (!rows) {
      return { success: false, error: INVALID_FILE };
    }

    await replaceCatapultImport(database, {
      teamId: staffContext.activeTeam.id,
      teamSessionId: parsed.data.sessionId,
      rows,
      players: parsed.data.players,
    });

    revalidatePath("/sessions", "layout");
    return { success: true };
  } catch (cause) {
    console.error("importCatapult", cause);
    return { success: false, error: IMPORT_FAILED };
  }
}
