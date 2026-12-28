"use client";

import { useEffect, useRef } from "react";
import type { Conversation as Talk } from "@/hooks/useConversation";
import { stripTags } from "@/lib/brain/stream";
import type { VoiceState } from "@/lib/types";
import Composer from "./Composer";

const STARTERS = ["A saree for a wedding, under ₹15,000", "A festive kurta for my father", "Something light for office"];

const VOICE_STATUS: Record<VoiceState, string> = {
  ready: "",
  warming: "Meera’s voice is warming up. Her replies are in the text for now.",
  unavailable: "Meera’s voice is unavailable right now. Her replies are in the text, and she will keep trying.",
};

function Transcript({ messages, partial }: Pick<Talk, "messages" | "partial">) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [messages, partial]);

  return (
    <div ref={box} className="transcript" aria-live="polite">
      {messages.map((m, i) => (
        <p key={i} className={m.role === "user" ? "said said-you" : "said"}>{stripTags(m.content)}</p>
      ))}
      {partial && <p className="said said-you opacity-60">{partial}…</p>}
    </div>
  );
}

function Timings({ latency, brain }: Pick<Talk, "latency" | "brain">) {
  if (latency.voice === undefined) return null;
  const rows = [
    ["Heard you", latency.ears],
    ["First word", latency.firstWord],
    ["Started speaking", latency.voice],
  ] as const;

  return (
    <details className="text-[0.8125rem] text-ink-soft">
      <summary className="cursor-pointer leading-11 tabular-nums">Replied in {(latency.voice / 1000).toFixed(1)} s</summary>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 pb-2 tabular-nums">
        {rows.map(([label, ms]) => ms !== undefined && <div key={label} className="contents"><dt>{label}</dt><dd className="text-right">{ms} ms</dd></div>)}
        <dt>Answered by</dt>
        <dd className="text-right">{brain}</dd>
      </dl>
    </details>
  );
}

export default function Conversation({ conversation }: { conversation: Talk }) {
  const { messages, partial, status, voiceState, ask } = conversation;
  const notices = [status, VOICE_STATUS[voiceState]].filter(Boolean);
  const fresh = messages.length === 1 && !partial;

  return (
    <div className="talk">
      <Transcript messages={messages} partial={partial} />
      {fresh && (
        <div className="starters">
          {STARTERS.map((text) => (
            <button key={text} type="button" className="pill" onClick={() => void ask(text)}>{text}</button>
          ))}
        </div>
      )}
      {notices.length > 0 && (
        <div className="text-[0.8125rem] text-maroon" role="status">
          {notices.map((text) => <p key={text}>{text}</p>)}
        </div>
      )}
      <Timings {...conversation} />
      <Composer {...conversation} />
    </div>
  );
}
