import type { Speaker, SpeakerEvents } from "@/lib/types";
import { createNeuttsPlayer } from "@/lib/voice/neutts";

/** A cold start loads the whole model, so the first sentence can take a while. */
const WARMING_AFTER_MS = 2500;
const GIVE_UP_MS = 60_000;

/** Speaks sentences in order with NeuTTS. A failed sentence is reported and skipped; the next one tries again. */
export function createSpeaker({ onStart, onIdle, onVoice }: SpeakerEvents = {}): Speaker {
  let queue = Promise.resolve();
  let pending = 0;
  let announced = false;
  let turn = new AbortController();

  const neutts = createNeuttsPlayer(() => {
    onVoice?.("ready");
    if (announced) return;
    announced = true;
    onStart?.();
  });

  async function say(text: string, signal: AbortSignal) {
    if (signal.aborted) return;
    const warming = setTimeout(() => !announced && onVoice?.("warming"), WARMING_AFTER_MS);
    try {
      await neutts.stream(text, AbortSignal.any([signal, AbortSignal.timeout(GIVE_UP_MS)]));
    } catch (err) {
      if (signal.aborted) return;
      console.warn("NeuTTS failed", err);
      onVoice?.("unavailable");
    } finally {
      clearTimeout(warming);
    }
  }

  return {
    async unlock() {
      await neutts.resume();
      // Starts loading the model early. If this fails, so does the first sentence, which reports it.
      void fetch("/api/speak").catch(() => {});
    },

    enqueue(text) {
      const { signal } = turn;
      pending++;
      queue = queue
        .then(() => say(text, signal))
        .then(async () => {
          if (signal.aborted || --pending) return;
          await neutts.whenDrained();
          if (signal.aborted || pending) return;
          announced = false;
          onIdle?.();
        });
    },

    stop() {
      turn.abort();
      turn = new AbortController();
      queue = Promise.resolve();
      pending = 0;
      announced = false;
      neutts.stop();
    },

    getMouth: neutts.mouth,

    get speaking() {
      return pending > 0;
    },
  };
}
