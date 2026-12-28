import * as THREE from "three";
import type { MouthShape } from "@/lib/types";

const { clamp, damp } = THREE.MathUtils;

/** Smooths the raw mouth signal and finds the beats in it, for the lips, shoulders and head alike. */
export function createSpeech() {
  const speech = {
    open: 0,
    wide: 0.5,
    /** Slow loudness: how much she is talking right now, 0..1. */
    energy: 0,
    /** Jumps to about 1 on a stressed syllable and dies away. */
    beat: 0,
    beats: 0,
    /** The beat with a soft attack, for anything that moves with it. */
    stress: 0,
    update(raw: MouthShape, dt: number) {
      speech.open = damp(speech.open, clamp(raw.open, 0, 1), raw.open > speech.open ? 26 : 17, dt);
      speech.wide = damp(speech.wide, raw.open > 0.03 ? raw.wide : 0.5, 13, dt);
      const stressed = speech.open - speech.energy > 0.24 && speech.beat < 0.18;
      speech.energy = damp(speech.energy, speech.open, 2.6, dt);
      speech.beat = damp(speech.beat, 0, 3.4, dt);
      if (stressed) {
        speech.beat = 1;
        speech.beats++;
      }
      speech.stress = damp(speech.stress, speech.beat, speech.beat > speech.stress ? 13 : 6, dt);
    },
  };
  return speech;
}

export type Speech = ReturnType<typeof createSpeech>;
