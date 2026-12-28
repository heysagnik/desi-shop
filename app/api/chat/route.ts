import { CATALOG } from "@/data/catalog";
import { localReply } from "@/lib/brain/local";
import { systemPrompt } from "@/lib/brain/prompt";

interface Msg {
  role: "user" | "assistant";
  content: string;
}

const groq = (model: string) => ({ name: "groq", url: "https://api.groq.com/openai/v1", key: () => process.env.GROQ_API_KEY, model: () => model });

// Tried in order. Each Groq model has its own rate limit.
const PROVIDERS = [
  groq(process.env.LLM_MODEL || "openai/gpt-oss-120b"),
  groq("openai/gpt-oss-20b"),
  { name: "inferkit", url: "https://inferkit.sagnik.workers.dev/v1", key: () => process.env.INFERKIT_API_KEY, model: () => process.env.INFERKIT_MODEL },
];

const textHeaders = (brain: string) => ({ "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Brain": brain });

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!Array.isArray(body?.messages)) return new Response("messages required", { status: 400 });
  const messages: Msg[] = body.messages
    .filter((m: Msg) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string")
    .slice(-16)
    .map((m: Msg) => ({ role: m.role, content: m.content.slice(0, 800) }));

  for (const p of PROVIDERS) {
    const key = p.key();
    const model = p.model();
    if (!key || !model) continue;
    try {
      // The timeout covers connection and headers only, not the stream.
      const timeout = new AbortController();
      const timer = setTimeout(() => timeout.abort(), 5000);
      const upstream = await fetch(`${p.url}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          stream: true,
          temperature: 0.6,
          max_tokens: 700,
          ...(model.includes("gpt-oss") ? { reasoning_effort: "low", include_reasoning: false } : {}),
          messages: [{ role: "system", content: systemPrompt(CATALOG) }, ...messages],
        }),
        signal: AbortSignal.any([timeout.signal, req.signal]),
      });
      clearTimeout(timer);
      if (!upstream.ok || !upstream.body) {
        console.error(`[chat] ${model} returned ${upstream.status}`);
        continue;
      }
      const reply = await nonEmpty(upstream.body.pipeThrough(new TextDecoderStream()).pipeThrough(sseToText()));
      if (!reply) {
        console.error(`[chat] ${model} sent an empty reply`);
        continue;
      }
      return new Response(reply.pipeThrough(new TextEncoderStream()), { headers: textHeaders(`${p.name}:${model}`) });
    } catch (err) {
      console.error(`[chat] ${p.name} failed:`, (err as Error).name);
    }
  }

  const userTurns = messages.filter((m) => m.role === "user").map((m) => m.content);
  return new Response(localReply(userTurns, CATALOG), { headers: textHeaders("local-rules") });
}

/** Waits for the first text, so a silent provider can still be replaced. Null if there is none. */
async function nonEmpty(stream: ReadableStream<string>) {
  const reader = stream.getReader();
  const first = await reader.read();
  if (first.done) return null;
  return new ReadableStream<string>({
    start: (controller) => controller.enqueue(first.value),
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) controller.close();
      else controller.enqueue(value);
    },
    cancel: (reason) => reader.cancel(reason),
  });
}

/** OpenAI-style server-sent events -> plain text deltas. */
function sseToText() {
  let buffer = "";
  return new TransformStream<string, string>({
    transform(chunk, controller) {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") continue;
        const event = JSON.parse(data);
        if (event.error) console.error("[chat] stream error:", event.error.message);
        const delta = event.choices?.[0]?.delta?.content;
        if (delta) controller.enqueue(delta);
      }
    },
  });
}
