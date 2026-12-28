import type * as THREE from "three";
import { Quaternion, Vector3 } from "three";

/** A bone that takes a small turn about the body's own axes on top of whatever the clips give it. Create it in the rest pose. */
export function createOverlay(bone: THREE.Object3D) {
  const toBone = bone.getWorldQuaternion(new Quaternion()).invert();
  const axes = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)].map((axis) => axis.applyQuaternion(toBone));
  const base = bone.quaternion.clone();
  const turn = new Quaternion();
  return {
    // The mixer skips bones whose clip value has not changed, so last frame's overlay must come off first.
    lift: () => void bone.quaternion.copy(base),
    lay(x: number, y: number, z: number) {
      base.copy(bone.quaternion);
      bone.quaternion.multiply(turn.setFromAxisAngle(axes[0], x));
      bone.quaternion.multiply(turn.setFromAxisAngle(axes[1], y));
      bone.quaternion.multiply(turn.setFromAxisAngle(axes[2], z));
    },
  };
}
