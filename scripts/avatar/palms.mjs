// Presses the two hands together for the namaste, measured on the skinned skin rather than on the bones.
import * as THREE from "three";
import { poseFinger, solveArm } from "./motion.mjs";

const FINGERS = ["Index", "Middle", "Ring", "Pinky"];
/** How far each surface goes past the middle, so breathing never opens a crack. */
const PRESS = 0.0006;
/** The heel of the hand is soft, and flattens more. */
const HEEL_PRESS = 0.003;

/** Fingers get this much thinner from one joint to the next. */
const TAPER = 0.0009;
/** Distance between neighbouring fingertips. */
const FINGER_WIDTH = 0.0138;

/** Follows a hand's skin vertices through a pose. */
function trackSkin(rig, mesh, side, inverseBinds) {
  const vertices = mesh.p.flatMap((p, i) => {
    if (!mesh.skin[i].size || p[0] * (side === "Left" ? 1 : -1) < 0) return [];
    const [owner] = [...mesh.skin[i]].sort((a, b) => b[1] - a[1])[0];
    return owner.startsWith(`${side}Hand`) ? [{ p: new THREE.Vector3(...p), skin: [...mesh.skin[i]], owner }] : [];
  });
  const [sum, point] = [new THREE.Vector3(), new THREE.Vector3()];
  return (test) => {
    rig.limbs.forEach((settle) => settle());
    rig.get("Hips").updateMatrixWorld(true);
    const matrices = new Map();
    const matrixOf = (name) => {
      if (!matrices.has(name)) matrices.set(name, rig.get(name).matrixWorld.clone().multiply(inverseBinds.get(name)));
      return matrices.get(name);
    };
    return vertices.filter(test).map(({ p, skin }) => {
      sum.set(0, 0, 0);
      for (const [name, w] of skin) sum.addScaledVector(point.copy(p).applyMatrix4(matrixOf(name)), w);
      return sum.clone();
    });
  };
}

/** Solves one arm so its palm and all of its fingers lie on the plane x = 0. */
export function pressPalm(rig, side, pose, mesh, inverseBinds, reset) {
  const sign = side === "Left" ? 1 : -1;
  const skin = trackSkin(rig, mesh, side, inverseBinds);
  // Depth past the middle: positive once the surface crosses to the other side.
  const depth = (points) => Math.max(...points.map((p) => -p.x * sign));
  const target = { ...pose, wrist: [...pose.wrist], fingers: [...pose.fingers] };

  for (let k = 0; k < 12; k++) {
    reset();
    solveArm(rig, side, target);
    const palm = skin((v) => v.owner === `${side}Hand`).sort((a, b) => a.y - b.y);
    const third = Math.floor(palm.length / 3);
    const [heel, knuckles] = [palm.slice(0, third), palm.slice(-third)];
    const height = knuckles[Math.floor(third / 2)].y - heel[Math.floor(third / 2)].y;
    target.fingers[0] += ((depth(knuckles) - PRESS - (depth(heel) - HEEL_PRESS)) / height) * sign * 0.6;
    target.wrist[0] += (depth(heel) - HEEL_PRESS) * sign;
  }

  // Lay every finger down as one straight line, at the height where its skin just meets the plane,
  // and side by side with its neighbours.
  const up = new THREE.Vector3(...target.fingers).setX(0).normalize();
  const across = new THREE.Vector3(...pose.palm).cross(up);
  const placeOf = (name) => rig.get(`${side}Hand${name}`).getWorldPosition(new THREE.Vector3());
  const middle = placeOf("Middle1").dot(across);
  const order = Math.sign(placeOf("Index1").dot(across) - middle);
  for (const [rank, finger] of [...FINGERS, "Thumb"].entries()) {
    const joints = [1, 2, 3].map((joint) => rig.get(`${side}Hand${finger}${joint}`));
    const tip = tipOf(mesh, `${side}Hand${finger}3`, inverseBinds);
    const pivots = [() => joints[1].getWorldPosition(new THREE.Vector3()), () => joints[2].getWorldPosition(new THREE.Vector3()), () => joints[2].localToWorld(tip.clone())];
    const place = finger === "Thumb" ? null : middle + order * (1 - rank) * FINGER_WIDTH;
    let turn = -joints[0].userData.fan * pose.thumb;
    let height = 0.009;
    const bends = [0, 0, 0];
    const lay = () => bends.forEach((bend, k) => poseFinger(rig, side, finger, k + 1, bend, turn));
    for (let pass = 0; pass < 10; pass++) {
      if (place !== null) {
        turn = bisect((value) => {
          turn = value;
          lay();
          return pivots[2]().dot(across) > place;
        });
      }
      pivots.forEach((pivot, k) => {
        bends[k] = bisect((value) => {
          bends[k] = value;
          lay();
          return pivot().x * sign < height - k * TAPER;
        });
      });
      lay();
      height += (depth(skin((v) => v.owner.startsWith(`${side}Hand${finger}`))) - PRESS) * 0.8;
    }
  }
  return skin(() => true);
}

/** The angle at which a test starts to hold. */
function bisect(holds) {
  let [low, high] = [-0.9, 0.9];
  for (let step = 0; step < 18; step++) {
    const middle = (low + high) / 2;
    if (holds(middle)) high = middle;
    else low = middle;
  }
  return low;
}

/** The end of a finger in its last joint's own space: the average of the farthest skin. */
function tipOf(mesh, joint, inverseBinds) {
  const points = mesh.p
    .filter((_, i) => (mesh.skin[i].get(joint) ?? 0) > 0.9)
    .map((p) => new THREE.Vector3(...p).applyMatrix4(inverseBinds.get(joint)))
    .sort((a, b) => b.length() - a.length())
    .slice(0, 24);
  return points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(points.length);
}
