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
        className="fixed bottom-24 right-5 z-40 flex items-center gap-2 rounded-full bg-[#102A43] px-4 py-3 text-xs font-bold text-white shadow-xl ring-2 ring-[#F2B134]/50 transition hover:bg-[#183B5A] sm:bottom-8 sm:right-8"
        title="Asistente IA para Administradores y Auditores"
      >
        <Sparkles className="h-4 w-4 text-[#F2B134]" />
        <span>Analista IA</span>
      </button>

      {open && (
        <div className="fixed bottom-24 right-4 z-50 flex h-[480px] w-[calc(100vw-2rem)] max-w-[400px] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl sm:bottom-8 sm:right-8">
          <div className="flex items-center justify-between bg-[#102A43] px-5 py-4 text-white">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F2B134] text-[#102A43]">
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold">Analista IA · Logistics</p>
                <p className="text-[10px] text-slate-300">
                  {statusQuery.data
                    ? `${statusQuery.data.provider} · ${statusQuery.data.configured ? "Conectada" : "Sin API Key"}`
                    : "Solo Admin y Auditor"}
                </p>
              </div>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {!online ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-slate-500">
              <WifiOff className="h-8 w-8 text-amber-500" />
              <p className="text-sm font-bold text-[#102A43]">Sin conexión a internet</p>
              <p className="text-xs">
                El asistente de IA requiere conexión. Tus estadísticas operativas básicas siguen disponibles en modo offline.
              </p>
            </div>
          ) : (
            <>
              <div className="flex-1 space-y-3 overflow-y-auto bg-[#F6F8FA] p-4">
                {messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        m.role === "user"
                          ? "bg-[#102A43] text-white"
                          : "border border-slate-200 bg-white text-[#102A43]"
                      }`}
                    >
                      {m.content}
                    </div>
                  </div>
                ))}
                {chatMutation.isPending && (
                  <div className="text-xs font-semibold text-slate-400">Analizando datos operativos…</div>
                )}
              </div>

              <div className="border-t border-slate-200 bg-white p-3">
                <div className="flex gap-2">
                  <input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && sendMessage()}
                    placeholder="Ej. Resume anomalías y efectividad…"
                    className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-[#102A43] outline-none focus:border-[#2C7A9B]"
                  />
                  <Button
                    onClick={sendMessage}
                    disabled={chatMutation.isPending || !input.trim()}
                    className="h-10 rounded-xl bg-[#102A43] px-3 hover:bg-[#183B5A]"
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
