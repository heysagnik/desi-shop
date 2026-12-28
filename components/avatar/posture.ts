import * as THREE from "three";
import type { Mood } from "@/lib/types";
import { Glide, wander } from "./easing";
import { createOverlay } from "./overlay";
import type { Speech } from "./speech";

const { clamp, randFloat } = THREE.MathUtils;

interface Carriage {
  /** Shoulder lift in radians, her left then her right. */
  left: number;
  right: number;
  /** Head pitch (down is positive), turn and tilt. */
  nod: number;
  turn: number;
  tilt: number;
  breath: number;
  /** How freely the body shifts its weight and the head drifts. */
  sway: number;
  /** How much the raised arms float. */
  float: number;
}

const CARRIAGES: Record<Mood, Carriage> = {
  idle: { left: 0, right: 0, nod: 0, turn: 0, tilt: 0.02, breath: 1, sway: 1, float: 0 },
  // Hardly any shoulder travel, or the pressed palms would slide apart.
  greeting: { left: 0, right: 0, nod: 0.05, turn: 0, tilt: 0, breath: 0.35, sway: 0.3, float: 0 },
  listening: { left: -0.02, right: 0.01, nod: 0.04, turn: 0, tilt: -0.07, breath: 0.9, sway: 0.8, float: 0 },
  thinking: { left: 0.03, right: 0.07, nod: -0.03, turn: -0.05, tilt: 0.03, breath: 0.8, sway: 0.7, float: 0.6 },
  talking: { left: 0, right: 0, nod: 0.01, turn: 0, tilt: 0, breath: 1.2, sway: 0.7, float: 0.5 },
  showing: { left: 0.07, right: -0.02, nod: 0.03, turn: 0.13, tilt: -0.04, breath: 1, sway: 0.8, float: 1 },
};
const CARRIAGE_KEYS = Object.keys(CARRIAGES.idle) as (keyof Carriage)[];

/** A collarbone that lifts without swinging the arm hanging from it. */
function createShoulder(collar: THREE.Object3D, arm: THREE.Object3D, side: number) {
  const axis = new THREE.Vector3(0, 0, 1).applyQuaternion(collar.getWorldQuaternion(new THREE.Quaternion()).invert());
  const [collarBase, armBase] = [collar.quaternion.clone(), arm.quaternion.clone()];
  const turn = new THREE.Quaternion();
  return {
    lift() {
      collar.quaternion.copy(collarBase);
      arm.quaternion.copy(armBase);
    },
    lay(angle: number) {
      collarBase.copy(collar.quaternion);
      armBase.copy(arm.quaternion);
      collar.quaternion.multiply(turn.setFromAxisAngle(axis, angle * side));
      arm.quaternion.premultiply(turn.invert());
    },
  };
}

/** Now and then she moves her weight to the other foot. The hips slide over it and the spine leans back to balance. */
function createWeight() {
  const slide = new Glide(0, 1.9);
  let [wait, goal] = [3.5, 0];
  return (dt: number) => {
    wait -= dt;
    if (wait <= 0) {
      goal = goal > 0 ? -randFloat(0.35, 1) : randFloat(0.35, 1);
      wait = randFloat(6, 11);
    }
    return slide.to(goal, dt);
  };
}

/** Small nods of agreement while the shopper speaks. */
function createNods() {
  let [wait, clock] = [2.2, -1];
  return (mood: Mood, dt: number) => {
    if (mood !== "listening") {
      wait = 2.2;
      if (clock < 0) return 0;
    }
    if (clock < 0) {
      wait -= dt;
      if (wait > 0) return 0;
      [clock, wait] = [0, randFloat(3.5, 7.5)];
    }
    clock += dt / 1.25;
    if (clock >= 1) {
      clock = -1;
      return 0;
    }
    // Two dips, the second one smaller, starting and ending at rest.
    return Math.sin(clock * 2 * Math.PI) ** 2 * (1 - 0.55 * clock) * Math.sin(clock * Math.PI) ** 0.5;
  };
}

/** Breathing, weight, shoulder shrugs on stressed words, and head carriage. */
export function createPosture(bone: (name: string) => THREE.Object3D, calm: boolean) {
  const [hips, low, spine, chest, neck, head] = ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head"].map((name) => createOverlay(bone(name)));
  const arms = (["Left", "Right"] as const).map((side) => createOverlay(bone(`${side}Arm`)));
  const left = createShoulder(bone("LeftShoulder"), bone("LeftArm"), 1);
  const right = createShoulder(bone("RightShoulder"), bone("RightArm"), -1);
  // Taken off in the reverse of the order they are laid on, because the shoulders and arms share a bone.
  const overlays = [hips, low, spine, chest, neck, head, ...arms, left, right];
  const root = bone("Hips");
  const rootPlace = root.position.clone();
  const carriage = Object.fromEntries(CARRIAGE_KEYS.map((key) => [key, new Glide(CARRIAGES.idle[key], 6.5)])) as Record<keyof Carriage, Glide>;
  const shrug = { left: 0, right: 0, speedLeft: 0, speedRight: 0 };
  const weight = createWeight();
  const nods = createNods();
  const life = calm ? 0.25 : 1;
  let [phase, heard, time] = [0, 0, 0];

  const spring = (side: "left" | "right", dt: number) => {
    const speed = side === "left" ? "speedLeft" : "speedRight";
    shrug[speed] += (-95 * shrug[side] - 13 * shrug[speed]) * dt;
    shrug[side] += shrug[speed] * dt;
  };

  return {
    release() {
      for (let k = overlays.length - 1; k >= 0; k--) overlays[k].lift();
    },
    /** glance is how far the eyes have wandered off, as [turn, pitch]; the head follows part of the way. */
    apply(mood: Mood, age: number, speech: Speech, glance: readonly [number, number], dt: number) {
      time += dt;
      const now = {} as Carriage;
      for (const key of CARRIAGE_KEYS) now[key] = carriage[key].to(CARRIAGES[mood][key], dt);

      phase += dt * (1.55 + speech.energy * 0.9);
      // In is quicker than out.
      const breath = (Math.sin(phase + 0.45 * Math.sin(phase)) * 0.5 + 0.5) * now.breath;

      if (speech.beats !== heard) {
        heard = speech.beats;
        if (!calm && mood !== "greeting") {
          shrug.speedLeft += randFloat(0.35, 1.05);
          shrug.speedRight += randFloat(0.35, 1.05);
        }
      }
      // A quick settle whenever she changes gesture.
      if (age === 0 && mood !== "greeting") {
        shrug.speedLeft += 0.7;
        shrug.speedRight += 0.7;
      }
      const step = Math.min(dt, 1 / 30);
      spring("left", step);
      spring("right", step);

      const sway = now.sway * life;
      const lean = (weight(dt) + 0.25 * wander(time * 0.5, 1)) * sway;
      const drift = [wander(time * 0.62, 2), wander(time * 0.45, 3), wander(time * 0.53, 4)].map((v) => v * sway);
      const nod = nods(mood, dt) * life;
      const bow = mood === "greeting" ? Math.sin(clamp((age - 0.45) / 2.2, 0, 1) * Math.PI) ** 2 * 0.18 : 0;
      const stress = calm || mood === "greeting" ? 0 : speech.stress;

      root.position.copy(rootPlace);
      root.position.x += lean * 0.013;
      root.position.y -= Math.abs(lean) * 0.002;
      hips.lay(0, lean * 0.012, -lean * 0.02);
      low.lay(drift[0] * 0.004, 0, lean * 0.017);
      spine.lay(-breath * 0.012, -lean * 0.008, lean * 0.012);
      chest.lay(-breath * 0.02 + bow * 0.25 + stress * 0.012, now.turn * 0.4 + drift[1] * 0.01, -lean * 0.004);

      const pitch = now.nod + nod * 0.075 + drift[0] * 0.016 - glance[1] * 0.3;
      const turn = now.turn + drift[1] * 0.032 + glance[0] * 0.32;
      const tilt = now.tilt + drift[2] * 0.02 - lean * 0.012;
      neck.lay(pitch * 0.4 + bow * 0.4 + breath * 0.012, turn * 0.4, tilt * 0.4);
      head.lay(pitch * 0.6 + bow * 0.6 + stress * 0.055 + breath * 0.012, turn * 0.6, tilt * 0.6);

      arms.forEach((arm, k) => {
        const float = now.float * life;
        const side = k ? -1 : 1;
        arm.lay(-0.02 * float * wander(time * 0.8, 5 + k) - 0.03 * float * stress, 0.012 * float * side * wander(time * 0.6, 7 + k), 0.014 * float * wander(time * 0.7, 9 + k));
      });
      left.lay(breath * 0.045 + now.left + shrug.left + stress * 0.025);
      right.lay(breath * 0.045 + now.right + shrug.right + stress * 0.025);
    },
  };
}
