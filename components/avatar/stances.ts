import * as THREE from "three";
import type { Mood } from "@/lib/types";
import { reach } from "./easing";

const PARTS = ["body", "leftArm", "rightArm", "leftHand", "rightHand", "leftFingers", "rightFingers"] as const;
type Part = (typeof PARTS)[number];

interface Stance {
  body: string;
  arms: string;
  /** Shortest time the gesture stays up, in seconds, even if the mood has moved on. */
  hold: number;
}

const STANCES: Record<Mood, Stance> = {
  idle: { body: "idle", arms: "crossed", hold: 0 },
  greeting: { body: "upright", arms: "namaste", hold: 3 },
  listening: { body: "listen", arms: "crossed", hold: 0 },
  thinking: { body: "think", arms: "think", hold: 0.6 },
  talking: { body: "talk", arms: "talk", hold: 0 },
  showing: { body: "idle", arms: "present", hold: 3 },
};

/** Seconds each part takes to change gesture. */
const FADE_S = { body: 1.25, Arm: 1.05, Hand: 1, Fingers: 0.95 };
/** The movement runs down the arm: the hand sets off after the arm, the fingers after the hand. */
const DELAY_S = { body: 0, Arm: 0.05, Hand: 0.12, Fingers: 0.2 };
const LAG_S = 0.14;
/** How quickly a change of gesture picks up speed, so a change of mind halfway has no kink. */
const PICKUP = 11;
/** Gestures with the hands together. Arms enter and leave them through the open pose, so they never cross. */
const JOINED = ["crossed", "namaste"];
const OPEN = "open";
const OPEN_WEIGHT = 4;

/** The left arm lies in front when crossed: it leaves first and arrives last. */
const lagOf = (part: Part, arms: string) => DELAY_S[sectionOf(part)] + (part.startsWith(arms === "crossed" ? "left" : "right") ? LAG_S : 0);

const sectionOf = (part: Part) => (part === "body" ? part : (part.replace(/^(left|right)/, "") as "Arm" | "Hand" | "Fingers"));

function partOf(bone: string): Part {
  const [, side, rest] = bone.match(/^(Left|Right)([A-Za-z]*)/) ?? [];
  if (!side) return "body";
  const section = rest === "Hand" ? "Hand" : rest.startsWith("Hand") ? "Fingers" : "Arm";
  return `${side === "Left" ? "left" : "right"}${section}`;
}

interface Layer {
  part: Part;
  clip: string;
  action: THREE.AnimationAction;
  progress: number;
  speed: number;
  weight: number;
}

/** Crossfades the captured clips and posed gestures, with body and each arm on its own layer. */
export function createStances(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
  const mixer = new THREE.AnimationMixer(root);
  const layers: Layer[] = PARTS.flatMap((part) =>
    clips.flatMap((clip) => {
      const tracks = clip.tracks.filter((track) => partOf(track.name) === part);
      if (!tracks.length) return [];
      const action = mixer.clipAction(new THREE.AnimationClip(`${clip.name}.${part}`, clip.duration, tracks));
      action.play();
      action.setEffectiveWeight(0);
      return [{ part, clip: clip.name, action, progress: 0, speed: 0, weight: 0 }];
    }),
  );

  let stance: Mood = "idle";
  let age = 0;
  /** Quick replies start talking almost at once, so a brief "showing" is remembered until she is free to gesture. */
  let toShow = false;
  for (const layer of layers) if (layer.clip === wanted(layer.part)) layer.progress = 1;

  function wanted(part: Part) {
    return part === "body" ? STANCES[stance].body : STANCES[stance].arms;
  }

  return {
    get stance() {
      return stance;
    },
    get age() {
      return age;
    },
    update(mood: Mood, dt: number) {
      age += dt;
      if (mood === "showing" && stance !== "showing") toShow = true;
      const next = toShow ? "showing" : mood;
      if (next !== stance && age >= STANCES[stance].hold) {
        stance = next;
        age = 0;
        toShow = false;
      }
      for (const part of PARTS) {
        const target = wanted(part);
        const pace = age < lagOf(part, STANCES[stance].arms) ? 0 : 1 / FADE_S[sectionOf(part)];
        let total = 0;
        let opening = 0;
        for (const layer of layers) {
          if (layer.part !== part || layer.clip === OPEN) continue;
          layer.speed = THREE.MathUtils.damp(layer.speed, layer.clip === target ? pace : -pace, PICKUP, dt);
          layer.progress = THREE.MathUtils.clamp(layer.progress + layer.speed * dt, 0, 1);
          if (layer.progress === 0 || layer.progress === 1) layer.speed = 0;
          layer.weight = reach(layer.progress);
          total += layer.weight;
          if (JOINED.includes(layer.clip)) opening = Math.max(opening, 4 * layer.weight * (1 - layer.weight) * OPEN_WEIGHT);
        }
        for (const layer of layers) {
          if (layer.part !== part) continue;
          if (layer.clip === OPEN) layer.weight = opening;
          layer.action.setEffectiveWeight(layer.weight / (total + opening));
        }
      }
      mixer.update(dt);
    },
  };
}
