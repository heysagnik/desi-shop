import * as THREE from "three";
import type { Mood } from "@/lib/types";
import { Glide } from "./easing";
import type { Speech } from "./speech";

const { clamp, randFloat } = THREE.MathUtils;

const CLOSE_S = 0.075;
const SHUT_S = 0.035;
const OPEN_S = 0.17;
const DOUBLE_BLINK = 0.16;
/** A touch past the shape's own end, so no white shows under either lid. */
const LID_TRAVEL = 1.1;

/** Fast close, a moment shut, slower open, at uneven intervals. */
function createBlink() {
  let wait = 1.4;
  let clock = -1;
  return (mood: Mood, dt: number) => {
    if (clock < 0) {
      wait -= dt;
      if (wait > 0) return 0;
      clock = 0;
    }
    clock += dt;
    if (clock < CLOSE_S) return Math.sin((clock / CLOSE_S) * (Math.PI / 2));
    if (clock < CLOSE_S + SHUT_S) return 1;
    const opening = (clock - CLOSE_S - SHUT_S) / OPEN_S;
    if (opening < 1) return 1 - opening * opening * (3 - 2 * opening);
    clock = -1;
    const slow = mood === "listening" || mood === "thinking" ? 1.25 : 1;
    wait = Math.random() < DOUBLE_BLINK ? 0.09 : randFloat(1.9, 5.4) * slow;
    return 0;
  };
}

interface Expression {
  mouthSmile: number;
  mouthDimple: number;
  cheekSquint: number;
  eyeSquint: number;
  eyeWide: number;
  browInnerUp: number;
  browDown: number;
  mouthPress: number;
}

const NEUTRAL: Expression = { mouthSmile: 0.84, mouthDimple: 0.3, cheekSquint: 0.6, eyeSquint: 0.32, eyeWide: 0, browInnerUp: 0.34, browDown: 0, mouthPress: 0.18 };
const EXPRESSIONS: Record<Mood, Expression> = {
  idle: NEUTRAL,
  greeting: { ...NEUTRAL, mouthSmile: 1.05, cheekSquint: 0.75, eyeSquint: 0.42, browInnerUp: 0.45 },
  listening: { ...NEUTRAL, mouthSmile: 0.78, cheekSquint: 0.45, browInnerUp: 0.55, eyeSquint: 0.18 },
  thinking: { ...NEUTRAL, mouthSmile: 0.2, mouthDimple: 0.5, cheekSquint: 0.1, eyeSquint: 0.3, browInnerUp: 0.15, browDown: 0.25, mouthPress: 0.45 },
  talking: { ...NEUTRAL, mouthSmile: 0.6, mouthDimple: 0.15, cheekSquint: 0.45, browInnerUp: 0.36 },
  showing: { ...NEUTRAL, mouthSmile: 0.95, browInnerUp: 0.48 },
};
const EXPRESSION_KEYS = Object.keys(NEUTRAL) as (keyof Expression)[];

/** Drives every blend shape on the head and the hair that follows it. */
export function createFace(meshes: THREE.SkinnedMesh[]) {
  const targets = meshes.filter((mesh) => mesh.morphTargetDictionary && mesh.morphTargetInfluences);
  const set = (shape: string, value: number) => {
    for (const mesh of targets) {
      const index = mesh.morphTargetDictionary![shape];
      if (index !== undefined) mesh.morphTargetInfluences![index] = value;
    }
  };
  const blink = createBlink();
  const glides = Object.fromEntries(EXPRESSION_KEYS.map((key) => [key, new Glide(NEUTRAL[key], 9)])) as Record<keyof Expression, Glide>;
  const now = { ...NEUTRAL };

  return (mood: Mood, speech: Speech, lookDown: number, dt: number) => {
    const goal = EXPRESSIONS[mood];
    for (const key of EXPRESSION_KEYS) now[key] = glides[key].to(goal[key], dt);

    const { open, wide, stress, energy } = speech;
    const voiced = clamp(open * 3, 0, 1);
    const round = clamp((0.46 - wide) / 0.34, 0, 1) * voiced;
    const spread = clamp((wide - 0.54) / 0.34, 0, 1) * voiced;
    const speaking = clamp(energy * 6, 0, 1);

    set("jawOpen", open * (0.5 - round * 0.14 - spread * 0.1));
    set("mouthLowerDown", open * (0.36 + spread * 0.3));
    set("mouthUpperUp", open * (0.26 + spread * 0.22));
    set("mouthFunnel", round * (0.4 + open * 0.5));
    set("mouthPucker", round * 0.85);
    set("mouthStretch", spread * 0.42);
    // Lips meet between words instead of hanging open.
    set("mouthPress", now.mouthPress * (1 - voiced) + speaking * (1 - voiced) * 0.22);
    set("mouthRollLower", speaking * (1 - voiced) * 0.14);
    set("mouthSmile", now.mouthSmile * (1 - round * 0.7) * (1 - open * 0.35));
    set("mouthDimple", now.mouthDimple * (1 - voiced * 0.6));

    set("cheekSquint", now.cheekSquint);
    set("browInnerUp", now.browInnerUp + stress * 0.26);
    set("browOuterUpLeft", stress * 0.19);
    set("browOuterUpRight", stress * 0.19);
    set("browDown", now.browDown);
    const lid = blink(mood, dt);
    set("eyeSquint", now.eyeSquint * (1 - lid));
    set("eyeBlink", Math.max(lid * LID_TRAVEL, 0.07 + clamp(lookDown, -0.1, 0.5) * 0.9));
  };
}
