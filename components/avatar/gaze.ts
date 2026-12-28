import * as THREE from "three";
import type { Mood } from "@/lib/types";
import { Glide } from "./easing";

const { clamp, damp, randFloat, randFloatSpread } = THREE.MathUtils;

const MAX_YAW = 0.42;
const MAX_PITCH = 0.26;

/** Where each mood looks, as [yaw, pitch] away from the camera, and how often it glances there. */
const GLANCES: Record<Mood, { at: [number, number]; chance: number }> = {
  idle: { at: [0.2, -0.04], chance: 0.18 },
  greeting: { at: [0, 0], chance: 0 },
  listening: { at: [0.06, -0.05], chance: 0.12 },
  thinking: { at: [-0.3, 0.2], chance: 0.8 },
  talking: { at: [-0.16, -0.06], chance: 0.2 },
  showing: { at: [0.34, -0.12], chance: 0.55 },
};

/** Keeps the eyes on the shopper through head movement, with small jumps and glances. */
export function createGaze(head: THREE.Object3D, eyes: THREE.Object3D[]) {
  const bindHead = head.getWorldQuaternion(new THREE.Quaternion());
  const toHead = bindHead.clone().invert();
  const rests = eyes.map((eye) => eye.quaternion.clone());
  const [place, direction] = [new THREE.Vector3(), new THREE.Vector3()];
  const [rotation, euler] = [new THREE.Quaternion(), new THREE.Euler(0, 0, 0, "YXZ")];
  let [yaw, pitch, offYaw, offPitch, wait] = [0, 0, 0, 0, 0];

  // The head sets off after the eyes, and more slowly.
  const follow = [new Glide(0, 4.5), new Glide(0, 4.5)];
  const glance: [number, number] = [0, 0];

  const look = (mood: Mood, camera: THREE.Camera, dt: number) => {
    wait -= dt;
    if (wait <= 0) {
      const { at, chance } = GLANCES[mood];
      const away = Math.random() < chance ? 1 : 0;
      offYaw = at[0] * away + randFloatSpread(0.035);
      offPitch = at[1] * away + randFloatSpread(0.02);
      wait = randFloat(0.7, away ? 1.5 : 2.6);
    }
    glance[0] = follow[0].to(offYaw, dt);
    glance[1] = follow[1].to(offPitch, dt);
    head.updateWorldMatrix(true, false);
    head.getWorldPosition(place);
    head.getWorldQuaternion(rotation).invert();
    direction.copy(camera.position).sub(place).applyQuaternion(rotation).applyQuaternion(bindHead).normalize();
    const wantYaw = clamp(Math.atan2(direction.x, direction.z) + offYaw, -MAX_YAW, MAX_YAW);
    const wantPitch = clamp(Math.asin(direction.y) + offPitch, -MAX_PITCH, MAX_PITCH);
    yaw = damp(yaw, wantYaw, 28, dt);
    pitch = damp(pitch, wantPitch, 28, dt);
    rotation.setFromEuler(euler.set(-pitch, yaw, 0)).multiply(bindHead).premultiply(toHead);
    for (let i = 0; i < eyes.length; i++) eyes[i].quaternion.copy(rotation).multiply(rests[i]);
    return -pitch;
  };
  return { look, glance };
}
