import { useCallback, useEffect, useRef, useState } from "react";
import { useShelf } from "@/hooks/useShelf";
import { type Message, streamReply } from "@/lib/brain/client";
import { isEcho } from "@/lib/brain/echo";
import { createReplyParser, stripTags } from "@/lib/brain/stream";
import type { Listener, Mood, MouthShape, Speaker, VoiceState } from "@/lib/types";
import { createSpeaker } from "@/lib/voice/speaker";
import { createTinyasrListener } from "@/lib/voice/tinyasrListener";

export interface Latency {
  ears?: number;
  firstWord?: number;
  voice?: number;
}

export type MicState = "off" | "loading" | "on";

const GREETING = "Namaste, I'm Meera. What are we shopping for today?";
const NO_EARS = "Voice input is unavailable. You can type to Meera instead.";
const NO_MIC = "Meera cannot use your microphone. Allow it in the browser, or type instead.";
const NAMASTE_MS = 600;
const SHUT: MouthShape = { open: 0, wide: 0.5 };

const since = (start: number) => Math.round(performance.now() - start);

export function useConversation() {
  const shelf = useShelf();
  const { show, focus } = shelf;
  const [open, setOpen] = useState(false);
  const [mood, setMood] = useState<Mood>("idle");
  const [messages, setMessages] = useState<Message[]>([]);
  const [partial, setPartial] = useState("");
  const [mic, setMic] = useState<MicState>("off");
  const [status, setStatus] = useState("");
  const [voiceState, setVoiceState] = useState<VoiceState>("ready");
  const [brain, setBrain] = useState("");
  const [latency, setLatency] = useState<Latency>({});

  const speaker = useRef<Speaker | null>(null);
  const listener = useRef<Listener | null>(null);
  const micWanted = useRef(false);
  const history = useRef<Message[]>([]);
  const request = useRef<AbortController | null>(null);
  const turnStart = useRef<number | null>(null);
  const saying = useRef("");
  const greetingHidden = useRef(false);

  const getMouth = useCallback(() => speaker.current?.getMouth() ?? SHUT, []);

  /** The greeting's text waits for Meera's voice, so the two arrive together. */
  const showGreeting = useCallback(() => {
    if (!greetingHidden.current) return;
    greetingHidden.current = false;
    setMessages(history.current);
  }, []);

  const getSpeaker = useCallback(() => {
    speaker.current ??= createSpeaker({
      onStart: () => {
        showGreeting();
        setMood("talking");
        if (turnStart.current === null) return;
        const voice = since(turnStart.current);
        turnStart.current = null;
        setLatency((l) => ({ ...l, voice }));
      },
      onIdle: () => setMood(request.current ? "thinking" : "listening"),
      onVoice: (state) => {
        if (state === "unavailable") showGreeting();
        setVoiceState(state);
      },
    });
    return speaker.current;
  }, [showGreeting]);

  const interrupt = useCallback(() => {
    request.current?.abort();
    request.current = null;
    speaker.current?.stop();
    showGreeting();
  }, [showGreeting]);

  const stop = useCallback(() => {
    interrupt();
    setMood("listening");
  }, [interrupt]);

  const ask = useCallback(
    async (text: string, speechEndedAt = performance.now()) => {
      const userText = text.trim();
      if (!userText) return;
      interrupt();
      const voice = getSpeaker();
      const controller = new AbortController();
      request.current = controller;
      turnStart.current = speechEndedAt;
      saying.current = "";
      setLatency({ ears: since(speechEndedAt) });
      setPartial("");
      setStatus("");
      setMood("thinking");

      const base: Message[] = [...history.current, { role: "user", content: userText }];
      history.current = base;
      setMessages(base);

      let reply = "";
      const parser = createReplyParser({
        onSentence: (sentence) => {
          saying.current += ` ${sentence}`;
          voice.enqueue(sentence);
        },
        onShow: (ids) => {
          if (show(ids)) setMood("showing");
        },
        onFocus: focus,
      });

      try {
        const sentAt = performance.now();
        await streamReply(base, controller.signal, {
          onBrain: setBrain,
          onChunk: (chunk) => {
            if (!reply) setLatency((l) => ({ ...l, firstWord: since(sentAt) }));
            reply += chunk;
            parser.push(chunk);
            setMessages([...base, { role: "assistant", content: stripTags(reply) }]);
          },
        });
        if (!controller.signal.aborted) parser.end();
      } catch (err) {
        if (!controller.signal.aborted) {
          console.error(err);
          setStatus("Meera could not hear the shop server. Please say that again.");
        }
      } finally {
        // An interrupted turn has already been followed by a newer one, which owns the history.
        if (request.current === controller) {
          if (reply) history.current = [...base, { role: "assistant", content: reply }];
          request.current = null;
          if (!voice.speaking) setMood("listening");
        }
      }
    },
    [focus, getSpeaker, interrupt, show],
  );

  const stopMic = useCallback(() => {
    listener.current?.stop();
    listener.current = null;
    micWanted.current = false;
    setMic("off");
    setPartial("");
  }, []);

  const startMic = useCallback(async () => {
    // Loading takes a while, and a second listener would send every sentence twice.
    if (micWanted.current) return;
    micWanted.current = true;
    setMic("loading");
    const hearsItself = (text: string) => !!speaker.current?.speaking && isEcho(text, saying.current);
    const giveUp = (reason: string) => {
      stopMic();
      setStatus(reason);
    };

    let ears: Listener;
    try {
      ears = await createTinyasrListener({
        onPartial: (text) => {
          if (hearsItself(text)) return;
          if (speaker.current?.speaking) interrupt();
          setPartial(text);
          setMood("listening");
        },
        onFinal: (text, endedAt) => {
          if (!hearsItself(text)) void ask(text, endedAt);
        },
        onStatus: setStatus,
        onLost: () => giveUp(NO_EARS),
      });
    } catch (err) {
      console.error(err);
      return giveUp(NO_EARS);
    }

    listener.current = ears;
    try {
      await ears.start();
      setMic("on");
    } catch (err) {
      console.error(err);
      giveUp(NO_MIC);
    }
  }, [ask, interrupt, stopMic]);

  const toggleMic = useCallback(() => (listener.current ? stopMic() : void startMic()), [startMic, stopMic]);

  /** Opens the shop. With a first request, Meera answers that instead of giving her usual greeting. */
  const enter = useCallback(
    async (firstRequest?: string) => {
      const voice = getSpeaker();
      await voice.unlock();
      setOpen(true);
      setMood("greeting");
      if (!firstRequest) {
        history.current = [{ role: "assistant", content: GREETING }];
        greetingHidden.current = true;
        saying.current = GREETING;
      }
      setTimeout(() => (firstRequest ? void ask(firstRequest) : voice.enqueue(GREETING)), NAMASTE_MS);
      void startMic();
    },
    [ask, getSpeaker, startMic],
  );

  const askFor = useCallback((text: string) => void (open ? ask(text) : enter(text)), [ask, enter, open]);

  const pick = useCallback(
    (id: string) => {
      const item = focus(id);
      if (item) askFor(`Tell me about the ${item.name}.`);
    },
    [focus, askFor],
  );

  useEffect(
    () => () => {
      interrupt();
      listener.current?.stop();
    },
    [interrupt],
  );

  return { shelf, open, mood, messages, partial, mic, status, voiceState, brain, latency, getMouth, ask, enter, pick, askFor, stop, toggleMic };
}

export type Conversation = ReturnType<typeof useConversation>;
