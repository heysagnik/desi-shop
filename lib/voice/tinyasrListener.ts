import type { Listener, ListenerEvents } from "@/lib/types";
import { type AsrEvent, createTranscript } from "@/lib/voice/transcript";

const BASE = "/asr/vendor/";
// Ends a turn if the end-of-turn model stays unsure.
const SILENCE_MS = 1200;

type WorkerMessage = { type: "ready" } | { type: "events"; events: AsrEvent[] } | { type: "error"; message: string };

export async function createTinyasrListener({ onPartial, onFinal, onLost }: ListenerEvents): Promise<Listener> {
  const worker = new Worker("/asr/worker.js");
  const transcript = createTranscript();
  let sessionStart = 0;
  let heard = 0; // samples the model has been given
  let timer: ReturnType<typeof setTimeout> | undefined;

  const finish = () => {
    clearTimeout(timer);
    const text = transcript.text();
    const endedAt = Math.min(performance.now(), sessionStart + transcript.endsAt() * 1000);
    transcript.clear();
    if (text) onFinal?.(text, endedAt);
  };

  const hear = (events: AsrEvent[]) => {
    const before = transcript.text();
    if (transcript.apply(events)) return finish();
    const text = transcript.text();
    if (text === before) return;
    onPartial?.(text);
    clearTimeout(timer);
    timer = setTimeout(finish, SILENCE_MS);
  };

  await new Promise<void>((resolve, reject) => {
    let ready = false;
    const fail = (message: string) => (ready ? onLost?.() : reject(new Error(message)));
    worker.onerror = () => fail("ASR worker failed");
    worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
      if (data.type === "ready") {
        ready = true;
        resolve();
      } else if (data.type === "error") fail(data.message);
      else hear(data.events);
    };
    worker.postMessage({ type: "init", base: BASE, model: "en-ru-uk", language: "en" });
  }).catch((err) => {
    worker.terminate();
    throw err;
  });

  let stream: MediaStream | null = null;
  let context: AudioContext | null = null;

  const stop = () => {
    clearTimeout(timer);
    transcript.clear();
    stream?.getTracks().forEach((track) => track.stop());
    void context?.close();
  };

  return {
    async start() {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      context = new AudioContext();
      await context.audioWorklet.addModule("/asr/pcm-worklet.js");
      const tap = new AudioWorkletNode(context, "pcm");
      tap.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
        // The model's clock only runs while it is fed, so realign it after the mic was off.
        heard += data.length;
        sessionStart = performance.now() - heard / 16;
        worker.postMessage({ type: "audio", samples: data }, [data.buffer]);
      };
      context.createMediaStreamSource(stream).connect(tap);
      await context.resume();
    },

    stop,

    dispose() {
      stop();
      worker.terminate();
    },
  };
}
