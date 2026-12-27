import { streamText } from "@repo/ai";
import { models } from "@repo/ai/lib/models";
import {
  analyzeTeamWellness,
  detectAnomalies,
  getPlayerRiskProfile,
} from "@repo/ai/tools";
import { database } from "@repo/database";
import {
  convertToModelMessages,
  type InferUITools,
  safeValidateUIMessages,
  stepCountIs,
  type UIMessage,
} from "ai";
import { z } from "zod";
import { getCurrentStaffContext } from "@/lib/auth-context";

const chatBodySchema = z.object({ messages: z.unknown() });

export async function POST(request: Request) {
  const staffContext = await getCurrentStaffContext();
  if (!staffContext?.activeTeam) {
    return new Response("Unauthorized", { status: 401 });
  }

  const team = await database.team.findUnique({
    where: { id: staffContext.activeTeam.id },
    select: {
      id: true,
      name: true,
    },
  });

  if (!team) {
    return new Response("Team not found", { status: 404 });
  }
  const activeSeason = staffContext.activeSeason;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const payload = chatBodySchema.safeParse(body);
  if (!payload.success) {
    return new Response("Invalid payload", { status: 400 });
  }

  const tools = { analyzeTeamWellness, getPlayerRiskProfile, detectAnomalies };
  const messages = await safeValidateUIMessages<
    UIMessage<unknown, never, InferUITools<typeof tools>>
  >({
    messages: payload.data.messages,
    tools,
  });
  if (!messages.success) {
    return new Response("Invalid messages", { status: 400 });
  }

  let modelMessages: ReturnType<typeof convertToModelMessages>;
  try {
    modelMessages = convertToModelMessages(messages.data);
  } catch {
    return new Response("Invalid messages", { status: 400 });
  }

  const result = streamText({
    model: models.chat,
    system: `Eres un asistente de análisis deportivo para el equipo "${team.name}".
Tu rol es ayudar al cuerpo técnico a entender el estado de bienestar y rendimiento de sus jugadores.

Contexto:
- Equipo: ${team.name}
- Team ID: ${team.id}
- Temporada activa: ${activeSeason?.name ?? "Sin temporada activa"} (ID: ${activeSeason?.id ?? "N/A"})

Reglas:
- Responde siempre en español
- Sé conciso y directo
- Usa datos concretos de las herramientas disponibles
- Prioriza las alertas y situaciones de riesgo
- Recomienda acciones específicas (reducir carga, programar fisio, dar descanso)
- Si no hay temporada activa, informa al usuario que debe crear una`,
    messages: modelMessages,
    tools,
    stopWhen: stepCountIs(5),
  });

  return result.toUIMessageStreamResponse();
}
