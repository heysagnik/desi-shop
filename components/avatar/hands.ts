import * as THREE from "three";
import type { Mood } from "@/lib/types";
import { Glide, wander } from "./easing";
import type { Speech } from "./speech";

const FINGERS = ["Index", "Middle", "Ring", "Pinky", "Thumb"];

/** How loose the hands are in each mood. Pressed or resting hands stay where they are. */
const LOOSE: Record<Mood, number> = { idle: 0.16, greeting: 0, listening: 0.16, thinking: 0.5, talking: 1, showing: 1 };

/** Radians the wrist trails behind, for each metre per second. */
const TRAIL = 0.16;
const MAX_TRAIL = 0.24;
const STIFFNESS = 130;
const DAMPING = 15;

/** Keeps the hands alive: the wrist trails a moving arm and settles after it, and the fingers never quite hold still. */
export function createHand(bone: (name: string) => THREE.Object3D, side: "Left" | "Right", calm: boolean) {
  const hand = bone(`${side}Hand`);
  const placeOf = (name: string) => bone(`${side}Hand${name}`).getWorldPosition(new THREE.Vector3());
  const wrist = hand.getWorldPosition(new THREE.Vector3());
  const forward = placeOf("Middle1").sub(wrist).normalize();
  const across = placeOf("Index1").sub(placeOf("Pinky1"));
  const palm = side === "Left" ? forward.clone().cross(across).normalize() : across.clone().cross(forward).normalize();
  const reachAxis = forward.clone().applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()).invert());

  const joints = FINGERS.flatMap((finger, f) =>
    [1, 2, 3].map((k) => {
      const node = bone(`${side}Hand${finger}${k}`);
      const along = placeOf(`${finger}2`).sub(placeOf(`${finger}1`));
      const curl = along.addScaledVector(palm, -along.dot(palm)).cross(palm).normalize();
      return {
        node,
        base: node.quaternion.clone(),
        axis: curl.applyQuaternion(node.getWorldQuaternion(new THREE.Quaternion()).invert()),
        seed: f * 0.55 + k * 0.2 + (side === "Left" ? 0 : 9),
        share: (finger === "Thumb" ? 0.4 : 1) * (k === 1 ? 0.8 : 1),
        /** Knuckles start before fingertips, the little finger before the index. */
        gather: new Glide(0, 16 - k * 3),
      };
    }),
  );

  const base = hand.quaternion.clone();
  const [last, now, speed] = [wrist.clone(), new THREE.Vector3(), new THREE.Vector3()];
  const [trail, push, goal] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const [turn, parent] = [new THREE.Quaternion(), new THREE.Quaternion()];
  const loose = new Glide(0, 6);
  let time = 0;

  return {
    lift() {
      hand.quaternion.copy(base);
      for (const joint of joints) joint.node.quaternion.copy(joint.base);
    },
    lay(mood: Mood, speech: Speech, dt: number) {
      time += dt;
      const slack = loose.to(calm ? LOOSE[mood] * 0.3 : LOOSE[mood], dt);
      base.copy(hand.quaternion);
      hand.updateWorldMatrix(true, false);
      hand.getWorldPosition(now);
      speed.copy(now).sub(last).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 2);
      last.copy(now);

      // The hand swings about the axis that carries its fingers against the way it is moving.
      goal.copy(reachAxis).applyQuaternion(hand.getWorldQuaternion(turn)).cross(speed).multiplyScalar(-TRAIL * (0.35 + 0.65 * slack));
      // Eases into its limit instead of hitting it.
      goal.divideScalar(1 + goal.length() / MAX_TRAIL);
      const step = Math.min(dt, 1 / 30);
      push.addScaledVector(goal.sub(trail), STIFFNESS * step).multiplyScalar(Math.exp(-DAMPING * step));
      trail.addScaledVector(push, step);
      const angle = trail.length();
      if (angle > 1e-5) {
        hand.parent!.getWorldQuaternion(parent);
        goal.copy(trail).divideScalar(angle).applyQuaternion(parent.invert());
        hand.quaternion.premultiply(turn.setFromAxisAngle(goal, angle));
      }

      const flick = Math.min(1, speed.length());
      for (const joint of joints) {
        joint.base.copy(joint.node.quaternion);
        const idle = 0.05 * wander(time * 0.7, joint.seed);
        const curl = joint.gather.to(slack * (idle + 0.12 * flick - 0.11 * speech.stress), dt) * joint.share;
        joint.node.quaternion.multiply(turn.setFromAxisAngle(joint.axis, curl));
      }
    },
  };
}
