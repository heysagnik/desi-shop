export interface Message {
  role: "user" | "assistant";
  content: string;
}

export const HEAVY_TRAFFIC = "We're seeing heavy traffic. Please wait a minute.";
const COOLDOWN_MS = 60_000;
let limitedUntil = 0;

/** Every model has used up its rate limit. */
export class RateLimited extends Error {}

interface ReplyHandlers {
  onBrain: (brain: string) => void;
  onChunk: (chunk: string) => void;
}

export async function streamReply(messages: Message[], signal: AbortSignal, { onBrain, onChunk }: ReplyHandlers) {
  if (Date.now() < limitedUntil) throw new RateLimited();
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // The traffic notice is ours, not something the model said.
    body: JSON.stringify({ messages: messages.filter((m) => m.content !== HEAVY_TRAFFIC) }),
    signal,
  });
  if (res.status === 429) {
    limitedUntil = Date.now() + COOLDOWN_MS;
    throw new RateLimited();
  }
  if (!res.ok || !res.body) throw new Error(`chat ${res.status}`);
  onBrain(res.headers.get("X-Brain") ?? "");
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done || signal.aborted) return;
    onChunk(value);
  }
}
