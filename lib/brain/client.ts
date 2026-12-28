export interface Message {
  role: "user" | "assistant";
  content: string;
}

interface ReplyHandlers {
  onBrain: (brain: string) => void;
  onChunk: (chunk: string) => void;
}

export async function streamReply(messages: Message[], signal: AbortSignal, { onBrain, onChunk }: ReplyHandlers) {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages }),
    signal,
  });
  if (!res.ok || !res.body) throw new Error(`chat ${res.status}`);
  onBrain(res.headers.get("X-Brain") ?? "");
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done || signal.aborted) return;
    onChunk(value);
  }
}
