"use client";

import { CpuIcon, PaperPlaneRightIcon } from "@phosphor-icons/react/ssr";
import { Message } from "@repo/ai/components/message";
import { Thread } from "@repo/ai/components/thread";
import { useChat } from "@repo/ai/lib/react";
import { Button } from "@repo/design-system/components/button";
import { Input } from "@repo/design-system/components/input";
import type { UIMessage } from "ai";
import { DefaultChatTransport } from "ai";
import { useEffect, useRef, useState } from "react";

const SUGGESTIONS = [
  "¿Cómo está el equipo hoy?",
  "¿Hay algún jugador en riesgo de lesión?",
  "¿Qué anomalías detectas esta semana?",
  "Analiza la carga de entrenamiento del equipo",
];

export function AnalysisChat() {
  const [input, setInput] = useState("");
  const [sendFailed, setSendFailed] = useState(false);
  const submittedDraft = useRef<string | null>(null);
  const { messages, regenerate, sendMessage, status } = useChat({
    onFinish({ isAbort, isDisconnect, isError }) {
      const draft = submittedDraft.current;
      if (draft !== null && !isAbort && !isDisconnect && !isError) {
        setInput((current) => (current === draft ? "" : current));
        submittedDraft.current = null;
      }
    },
    transport: new DefaultChatTransport({ api: "/api/chat" }),
  });
  const scrollRef = useRef<HTMLDivElement>(null);

  const isLoading = status === "streaming" || status === "submitted";

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll to the bottom whenever a message is added or streamed
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  async function submitPrompt(
    text: string,
    draft: string | null,
    messageId?: string
  ) {
    submittedDraft.current = draft;
    setSendFailed(false);
    try {
      await sendMessage({ text, messageId });
    } catch {
      setInput((current) => current || text);
      setSendFailed(true);
    }
  }

  async function retryResponse() {
    setSendFailed(false);
    try {
      await regenerate();
    } catch {
      setSendFailed(true);
    }
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (isLoading || !input.trim()) {
      return;
    }
    const failedMessage =
      status === "error" && submittedDraft.current !== null
        ? [...messages].reverse().find((message) => message.role === "user")
        : undefined;
    return submitPrompt(input, input, failedMessage?.id);
  }

  return (
    <div className="flex flex-1 flex-col border border-border-secondary bg-bg-primary">
      <div className="flex-1 overflow-y-auto" ref={scrollRef}>
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-6 p-8">
            <div className="flex flex-col items-center gap-2 text-center">
              <CpuIcon className="h-12 w-12 text-text-tertiary" />
              <h3 className="font-semibold text-lg text-text-primary">
                Asistente de análisis
              </h3>
              <p className="max-w-sm text-sm text-text-secondary">
                Consulta el estado del equipo, jugadores en riesgo y tendencias
                de carga con preguntas concretas.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((suggestion) => (
                <Button
                  className="text-xs"
                  disabled={isLoading}
                  key={suggestion}
                  onClick={() => submitPrompt(suggestion, null)}
                  size="sm"
                  variant="outline"
                >
                  {suggestion}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <Thread>
            {messages.map((message: UIMessage) => (
              <Message data={message} key={message.id} />
            ))}
          </Thread>
        )}
      </div>

      <div className="border-border-secondary border-t p-4">
        {sendFailed || status === "error" ? (
          <div className="mb-2 flex items-center gap-2">
            <p className="text-danger text-sm" role="alert">
              No se pudo completar la consulta. Vuelve a intentarlo.
            </p>
            {status === "error" ? (
              <Button
                onClick={retryResponse}
                size="sm"
                type="button"
                variant="outline"
              >
                Reintentar
              </Button>
            ) : null}
          </div>
        ) : null}
        <form className="flex gap-2" onSubmit={handleSubmit}>
          <Input
            className="flex-1"
            disabled={isLoading}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ej: ¿Quién necesita seguimiento hoy?"
            value={input}
          />
          <Button
            aria-label="Enviar mensaje"
            disabled={isLoading || !input.trim()}
            size="icon"
            type="submit"
          >
            <PaperPlaneRightIcon className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}
