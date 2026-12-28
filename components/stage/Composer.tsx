"use client";

import { type FormEvent, useState } from "react";
import { MicIcon, MicOffIcon, SendIcon, StopIcon } from "@/components/icons";
import type { Conversation, MicState } from "@/hooks/useConversation";

const MIC_LABEL: Record<MicState, string> = { on: "Turn the microphone off", off: "Turn the microphone on", loading: "Starting the microphone" };

/** Microphone, text box and send or stop. Docked to the bottom of the screen on phones. */
export default function Composer({ mic, mood, ask, stop, toggleMic }: Pick<Conversation, "mic" | "mood" | "ask" | "stop" | "toggleMic">) {
  const [input, setInput] = useState("");
  const busy = mood === "thinking" || mood === "talking" || mood === "showing";
  const canStop = busy && !input.trim();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(input);
    setInput("");
  };

  return (
    <form onSubmit={submit} className="composer">
      <button type="button" className="round" data-mic={mic} onClick={toggleMic} disabled={mic === "loading"} aria-label={MIC_LABEL[mic]} aria-pressed={mic === "on"}>
        {mic === "on" ? <MicIcon /> : <MicOffIcon />}
      </button>
      <input
        className="field"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder={mic === "on" ? "Speak or type" : "Type here"}
        aria-label="Message Meera"
        enterKeyHint="send"
        autoComplete="off"
      />
      {canStop ? (
        <button type="button" className="round" onClick={stop} aria-label="Stop Meera"><StopIcon /></button>
      ) : (
        <button type="submit" className="round round-solid" disabled={!input.trim()} aria-label="Send"><SendIcon /></button>
      )}
    </form>
  );
}
