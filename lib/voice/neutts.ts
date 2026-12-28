import type { MouthShape } from "@/lib/types";

const LEAD_S = 0.02;
const SILENT: MouthShape = { open: 0, wide: 0.5 };

/** Plays PCM16 streams from /api/speak back to back on one WebAudio timeline. */
export function createNeuttsPlayer(onAudible: () => void) {
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 512;
  analyser.connect(context.destination);
  const wave = new Float32Array(analyser.fftSize);
  const spectrum = new Uint8Array(analyser.frequencyBinCount);
  const sources = new Set<AudioBufferSourceNode>();
  let endsAt = 0;
  let drained: (() => void) | null = null;

  function schedule(samples: Int16Array, rate: number) {
    const buffer = context.createBuffer(1, samples.length, rate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) channel[i] = samples[i] / 32768;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(analyser);
    source.onended = () => {
      sources.delete(source);
      if (!sources.size) drained?.();
    };
    endsAt = Math.max(endsAt, context.currentTime + LEAD_S);
    source.start(endsAt);
    endsAt += buffer.duration;
    sources.add(source);
    onAudible();
  }

  return {
    resume: () => context.resume(),

    /** Resolves once the whole sentence has been received and scheduled. */
    async stream(text: string, signal: AbortSignal) {
      const res = await fetch("/api/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal,
      });
      if (!res.ok || !res.body) throw new Error(`tts ${res.status}`);
      const rate = Number(res.headers.get("X-Sample-Rate")) || 24000;
      const reader = res.body.getReader();
      let carry = new Uint8Array(0);
      let heard = false;
      for (;;) {
        const { done, value } = await reader.read();
        if (signal.aborted) throw signal.reason;
        if (done) {
          if (!heard) throw new Error("tts sent no audio");
          return;
        }
        const bytes = new Uint8Array(carry.length + value.length);
        bytes.set(carry);
        bytes.set(value, carry.length);
        const even = bytes.length - (bytes.length % 2);
        carry = bytes.slice(even);
        if (!even) continue;
        heard = true;
        schedule(new Int16Array(bytes.buffer, 0, even / 2), rate);
      }
    },

    whenDrained() {
      return new Promise<void>((resolve) => {
        if (!sources.size) return resolve();
        drained = resolve;
      });
    },

    stop() {
      for (const source of sources) {
        source.onended = null;
        source.stop();
      }
      sources.clear();
      endsAt = 0;
      drained?.();
    },

    mouth(): MouthShape {
      if (!sources.size) return SILENT;
      analyser.getFloatTimeDomainData(wave);
      let energy = 0;
      for (const sample of wave) energy += sample * sample;
      analyser.getByteFrequencyData(spectrum);
      let total = 0;
      let weighted = 0;
      for (let i = 0; i < spectrum.length; i++) {
        total += spectrum[i];
        weighted += spectrum[i] * i;
      }
      const centroid = total ? weighted / total / spectrum.length : 0;
      return {
        open: Math.min(1, Math.sqrt(energy / wave.length) * 5),
        wide: Math.min(1, centroid * 3),
      };
    },
  };
}
