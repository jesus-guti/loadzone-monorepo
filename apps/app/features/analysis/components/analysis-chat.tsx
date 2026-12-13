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
  const { messages, sendMessage, status } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
  });
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const isLoading = status === "streaming" || status === "submitted";

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll to the bottom whenever a message is added or streamed
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim()) {
      sendMessage({ text: input });
      setInput("");
    }
  };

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
                  key={suggestion}
                  onClick={() => sendMessage({ text: suggestion })}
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
        <form className="flex gap-2" onSubmit={handleSubmit}>
          <Input
            className="flex-1"
            disabled={isLoading}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ej: ¿Quién necesita seguimiento hoy?"
            value={input}
          />
          <Button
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
