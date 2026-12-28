import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { Bot, Send, Sparkles, WifiOff, X } from "lucide-react";
import { useState } from "react";

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

export function AiAssistantPanel({ online }: { online: boolean }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: "assistant",
      content:
        "Hola. Puedo analizar asistencia, horas extra, viáticos, ahorro Hino-Flete y KPIs de efectividad de entrega. ¿Qué deseas consultar?",
    },
  ]);

  const statusQuery = trpc.ai.status.useQuery(undefined, { enabled: open && online });
  const chatMutation = trpc.ai.chat.useMutation();

  const sendMessage = async () => {
    const q = input.trim();
    if (!q || !online || chatMutation.isPending) return;
    const nextHistory = [...messages];
    setMessages((prev) => [...prev, { role: "user", content: q }]);
    setInput("");
    try {
      const res = await chatMutation.mutateAsync({
        question: q,
        history: nextHistory.slice(-6),
      });
      setMessages((prev) => [...prev, { role: "assistant", content: res.reply }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: err instanceof Error ? `Error al consultar IA: ${err.message}` : "Error inesperado.",
        },
      ]);
    }
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="sigol-glass-sheet fixed right-3 z-40 flex min-h-11 items-center gap-2 rounded-full px-4 text-[12px] font-bold text-[#1B242C] bottom-[calc(5.6rem+env(safe-area-inset-bottom))]"
        title="Asistente IA para Administradores y Auditores"
      >
        <Sparkles className="h-4 w-4" />
        <span>Analista IA</span>
      </button>

      {open && (
        <div className="sigol-glass-sheet fixed right-3 z-50 flex h-[min(480px,calc(100dvh-8rem))] w-[calc(100vw-1.5rem)] max-w-[400px] flex-col overflow-hidden rounded-3xl bottom-[calc(5.6rem+env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between border-b border-[#D5D0C6] px-5 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1B242C] text-[#F7F4EE]">
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[14px] font-bold text-[#1B242C]">Analista IA</p>
                <p className="text-[12px] text-[#3E4A54]">
                  {statusQuery.data
                    ? `${statusQuery.data.provider} · ${statusQuery.data.configured ? "Conectada" : "Sin API Key"}`
                    : "Solo Admin y Auditor"}
                </p>
              </div>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="min-h-11 min-w-11 rounded-lg p-1.5 text-[#3E4A54] hover:bg-[#EFEBE3]"
              aria-label="Cerrar analista"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {!online ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-[#3E4A54]">
              <WifiOff className="h-8 w-8 text-amber-500" />
              <p className="text-sm font-bold text-[#1B242C]">Sin conexión a internet</p>
              <p className="text-xs">
                El asistente de IA requiere conexión. Tus estadísticas operativas básicas siguen disponibles en modo offline.
              </p>
            </div>
          ) : (
            <>
              <div className="flex-1 space-y-3 overflow-y-auto bg-[#F7F4EE] p-4">
                {messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        m.role === "user"
                          ? "bg-[#1B242C] text-[#F7F4EE]"
                          : "border border-[#D5D0C6] bg-[#F7F4EE] text-[#1B242C]"
                      }`}
                    >
                      {m.content}
                    </div>
                  </div>
                ))}
                {chatMutation.isPending && (
                  <div className="text-xs font-semibold text-[#3E4A54]">Analizando datos operativos…</div>
                )}
              </div>

              <div className="border-t border-[#D5D0C6] bg-[#F7F4EE] p-3">
                <div className="flex gap-2">
                  <input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && sendMessage()}
                    placeholder="Ej. Resume anomalías y efectividad…"
                    className="h-10 flex-1 rounded-xl border border-[#D5D0C6] bg-[#EFEBE3] px-3 text-xs text-[#1B242C] outline-none focus:border-[#3E4A54]"
                  />
                  <Button
                    onClick={sendMessage}
                    disabled={chatMutation.isPending || !input.trim()}
                    className="h-10 rounded-xl bg-[#D9920B] text-[#1B242C] px-3 hover:bg-[#C4840A]"
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
