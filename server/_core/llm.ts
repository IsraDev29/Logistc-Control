import { ENV } from "./env";

export type Role = "system" | "user" | "assistant" | "tool" | "function";

export type TextContent = { type: "text"; text: string };
export type ImageContent = { type: "image_url"; image_url: { url: string; detail?: "auto" | "low" | "high" } };
export type FileContent = {
  type: "file_url";
  file_url: { url: string; mime_type?: "audio/mpeg" | "audio/wav" | "application/pdf" | "audio/mp4" | "video/mp4" };
};
export type MessageContent = string | TextContent | ImageContent | FileContent;

export type Message = {
  role: Role;
  content: MessageContent | MessageContent[];
  name?: string;
  tool_call_id?: string;
};

export type InvokeParams = {
  messages: Message[];
  maxTokens?: number;
  max_tokens?: number;
  model?: string;
};

export type InvokeResult = {
  id: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: { role: Role; content: string };
    finish_reason: string | null;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
};

function messageToText(content: MessageContent | MessageContent[]): string {
  if (typeof content === "string") return content;
  const list = Array.isArray(content) ? content : [content];
  return list
    .map((part) => (typeof part === "string" ? part : part.type === "text" ? part.text : JSON.stringify(part)))
    .join("\n");
}

function isPlaceholderKey(key: string): boolean {
  const k = key.trim();
  return !k || (k.startsWith("<") && k.endsWith(">"));
}

export function isAIConfigured(): boolean {
  switch (ENV.aiProvider) {
    case "gemini":
      return !isPlaceholderKey(ENV.geminiApiKey);
    case "openai":
      return !isPlaceholderKey(ENV.openaiApiKey);
    case "anthropic":
      return !isPlaceholderKey(ENV.anthropicApiKey);
    case "custom":
      return Boolean(ENV.aiBaseUrl && !isPlaceholderKey(ENV.aiApiKey));
    default:
      return false;
  }
}

async function invokeGemini(params: InvokeParams): Promise<InvokeResult> {
  const model = params.model || ENV.aiModel || "gemini-3.5-flash-lite";
  const apiKey = ENV.geminiApiKey;
  if (isPlaceholderKey(apiKey)) {
    throw new Error("GEMINI_API_KEY no está configurada en .env");
  }

  const systemParts = params.messages
    .filter((m) => m.role === "system")
    .map((m) => ({ text: messageToText(m.content) }));

  const contents = params.messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: messageToText(m.content) }],
    }));

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const body: Record<string, unknown> = {
    contents,
    generationConfig: {
      maxOutputTokens: params.maxTokens ?? params.max_tokens ?? ENV.aiMaxTokens,
      temperature: ENV.aiTemperature,
    },
  };
  if (systemParts.length > 0) {
    body.systemInstruction = { parts: systemParts };
  }

  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini error ${res.status}: ${errText}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
  };

  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") || "";
  return {
    id: `gemini-${Date.now()}`,
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [
      {
        index: 0,
        message: { role: "assistant", content: text },
        finish_reason: data.candidates?.[0]?.finishReason ?? "stop",
      },
    ],
    usage: data.usageMetadata
      ? {
          prompt_tokens: data.usageMetadata.promptTokenCount ?? 0,
          completion_tokens: data.usageMetadata.candidatesTokenCount ?? 0,
          total_tokens: data.usageMetadata.totalTokenCount ?? 0,
        }
      : undefined,
  };
}

async function invokeOpenAICompatible(
  baseUrl: string,
  apiKey: string,
  model: string,
  params: InvokeParams
): Promise<InvokeResult> {
  const url = `${baseUrl.replace(/\/$/, "")}/v1/chat/completions`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: params.messages.map((m) => ({ role: m.role, content: messageToText(m.content) })),
      max_tokens: params.maxTokens ?? params.max_tokens ?? ENV.aiMaxTokens,
      temperature: ENV.aiTemperature,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`LLM error ${res.status}: ${errText}`);
  }
  return (await res.json()) as InvokeResult;
}

async function invokeAnthropic(params: InvokeParams): Promise<InvokeResult> {
  const apiKey = ENV.anthropicApiKey;
  if (isPlaceholderKey(apiKey)) {
    throw new Error("ANTHROPIC_API_KEY no está configurada en .env");
  }
  const model = params.model || ENV.aiModel || "claude-3-5-sonnet-latest";
  const systemText = params.messages
    .filter((m) => m.role === "system")
    .map((m) => messageToText(m.content))
    .join("\n\n");

  const messages = params.messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: messageToText(m.content),
    }));

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: params.maxTokens ?? params.max_tokens ?? ENV.aiMaxTokens,
      temperature: ENV.aiTemperature,
      ...(systemText ? { system: systemText } : {}),
      messages,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Anthropic error ${res.status}: ${errText}`);
  }
  const data = (await res.json()) as {
    id: string;
    model: string;
    content?: Array<{ text?: string }>;
    stop_reason?: string;
    usage?: { input_tokens?: number; output_tokens?: number };
  };
  const text = data.content?.map((c) => c.text ?? "").join("") || "";
  return {
    id: data.id,
    created: Math.floor(Date.now() / 1000),
    model: data.model,
    choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: data.stop_reason ?? "stop" }],
    usage: data.usage
      ? {
          prompt_tokens: data.usage.input_tokens ?? 0,
          completion_tokens: data.usage.output_tokens ?? 0,
          total_tokens: (data.usage.input_tokens ?? 0) + (data.usage.output_tokens ?? 0),
        }
      : undefined,
  };
}

export async function invokeLLM(params: InvokeParams): Promise<InvokeResult> {
  const provider = ENV.aiProvider;
  if (provider === "gemini") return invokeGemini(params);
  if (provider === "anthropic") return invokeAnthropic(params);
  if (provider === "openai") {
    if (isPlaceholderKey(ENV.openaiApiKey)) throw new Error("OPENAI_API_KEY no está configurada en .env");
    return invokeOpenAICompatible("https://api.openai.com", ENV.openaiApiKey, params.model || ENV.aiModel || "gpt-4o-mini", params);
  }
  if (provider === "custom") {
    if (!ENV.aiBaseUrl || isPlaceholderKey(ENV.aiApiKey)) {
      throw new Error("AI_BASE_URL y AI_API_KEY deben configurarse para AI_PROVIDER=custom");
    }
    return invokeOpenAICompatible(ENV.aiBaseUrl, ENV.aiApiKey, params.model || ENV.aiModel, params);
  }
  throw new Error(`Proveedor de IA no soportado o sin clave API: ${provider}`);
}
