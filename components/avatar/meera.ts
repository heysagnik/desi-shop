import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { Mood, MouthShape } from "@/lib/types";
import { createFace } from "./face";
import { createGaze } from "./gaze";
import { createHand } from "./hands";
import { createLimb } from "./limbs";
import { dressModel } from "./materials";
import { createPosture } from "./posture";
import { createSpeech } from "./speech";
import { createStances } from "./stances";

/** Brings the loaded model to life. Call update once per frame. */
export function createMeera({ scene: source, animations }: GLTF, calm: boolean) {
  const scene = clone(source);
  const meshes = dressModel(scene);
  scene.updateMatrixWorld(true);
  const bone = (name: string) => {
    const found = scene.getObjectByName(name);
    if (!found) throw new Error(`The avatar has no ${name} bone`);
    return found;
  };
  const limbs = [createLimb(bone, "Left"), createLimb(bone, "Right")];
  const speech = createSpeech();
  const posture = createPosture(bone, calm);
  const gaze = createGaze(bone("Head"), [bone("LeftEye"), bone("RightEye")]);
  const hands = [createHand(bone, "Left", calm), createHand(bone, "Right", calm)];
  const face = createFace(meshes);
  const stances = createStances(scene, animations);

  return {
    scene,
    update(mood: Mood, mouth: MouthShape, camera: THREE.Camera, delta: number) {
      const dt = THREE.MathUtils.clamp(delta, 0, 0.1);
      speech.update(mouth, dt);
      for (const hand of hands) hand.lift();
      posture.release();
      stances.update(mood, calm ? dt * 0.6 : dt);
      posture.apply(stances.stance, stances.age, speech, gaze.glance, dt);
      for (const hand of hands) hand.lay(stances.stance, speech, dt);
      for (const settle of limbs) settle();
      face(mood, speech, gaze.look(mood, camera, dt), dt);
    },
  };
}
