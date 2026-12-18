export const providers = {
  OpenAI: { model: "gpt-4.1-mini", base: "https://api.openai.com/v1" },
  Anthropic: { model: "claude-sonnet-4-6", base: "https://api.anthropic.com/v1" },
  Gemini: { model: "gemini-2.5-flash", base: "https://generativelanguage.googleapis.com/v1beta" },
  OpenRouter: { model: "openai/gpt-4.1-mini", base: "https://openrouter.ai/api/v1" },
  Ollama: { model: "llama3.2", base: "http://localhost:11434/v1" },
  Custom: { model: "", base: "" },
};
export type Provider = keyof typeof providers;
export type Settings = { provider: Provider; model: string; base: string; key: string };
export type Message = { role: "user" | "assistant"; content: string };
export function endpoint({ provider, base }: Settings) {
  let url: URL;
  try {
    url = new URL(provider === "Custom" || provider === "Ollama" ? base : providers[provider].base);
  } catch {
    throw Error("Enter a valid API base URL.");
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (!local && provider === "Ollama") ||
    !(url.protocol === "https:" || (local && url.protocol === "http:"))
  )
    throw Error("Use HTTPS or a local HTTP server. Omit credentials and URL parameters.");
  return url.href.replace(/\/+$/, "");
}

/** Direct browser transport. Never send a key in the URL, to RoboSim, or on redirects. */
export async function ask(settings: Settings, system: string, messages: Message[], signal: AbortSignal) {
  const { provider, key, model } = settings,
    base = endpoint(settings);
  if (!model.trim() || (!key.trim() && provider !== "Ollama" && provider !== "Custom"))
    throw Error("Enter your model and API key.");
  if (key && (JSON.stringify(messages).includes(key) || system.includes(key)))
    throw Error("Remove the key from your prompt or selected context.");
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  let path = "/chat/completions",
    payload: unknown;
  if (provider === "Anthropic") {
    path = "/messages";
    headers["x-api-key"] = key;
    headers["anthropic-version"] = "2023-06-01";
    headers["anthropic-dangerous-direct-browser-access"] = "true";
    payload = { model, system, messages, max_tokens: 5000 };
  } else if (provider === "Gemini") {
    headers["x-goog-api-key"] = key;
    path = "/models/" + encodeURIComponent(model) + ":generateContent";
    payload = {
      system_instruction: { parts: [{ text: system }] },
      contents: messages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
    };
  } else {
    if (key) headers.Authorization = "Bearer " + key;
    payload = { model, messages: [{ role: "system", content: system }, ...messages] };
  }
  const res = await fetch(base + path, {
    method: "POST",
    signal,
    redirect: "error",
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok)
    throw Error(
      res.status === 429
        ? "Provider rate limit reached. Try again later."
        : [401, 403].includes(res.status)
          ? "Provider refused the key or model. Check access."
          : "Provider error " + res.status + ". Verify model and API settings.",
    );
  const result = await res.json();
  const text =
    provider === "Anthropic"
      ? result.content?.find((part: { type: string }) => part.type === "text")?.text
      : provider === "Gemini"
        ? result.candidates?.[0]?.content?.parts?.find((part: { text: string }) => part.text)?.text
        : result.choices?.[0]?.message?.content;
  if (typeof text !== "string" || !text.trim() || text.length > 100000 || (key && text.includes(key)))
    throw Error("The provider returned an empty, oversized or unsafe reply.");
  return text as string;
}
