// Motion: Rocketbox captures moved onto the avatar's skeleton, plus arm poses solved with IK.
import fs from "node:fs";
import * as THREE from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";

const FPS = 15;
const FINGERS = { Thumb: 0, Index: 1, Middle: 2, Ring: 3, Pinky: 4 };
const SOURCE = { Hips: "Bip01_Pelvis", Spine: "Bip01_Spine", Spine1: "Bip01_Spine1", Spine2: "Bip01_Spine2", Neck: "Bip01_Neck", Head: "Bip01_Head" };
for (const [side, s] of [["Left", "L"], ["Right", "R"]]) {
  Object.assign(SOURCE, { [`${side}Shoulder`]: `Bip01_${s}_Clavicle`, [`${side}Arm`]: `Bip01_${s}_UpperArm`, [`${side}ForeArm`]: `Bip01_${s}_Forearm`, [`${side}Hand`]: `Bip01_${s}_Hand` });
  for (const [finger, n] of Object.entries(FINGERS)) for (let k = 1; k <= 3; k++) SOURCE[`${side}Hand${finger}${k}`] = `Bip01_${s}_Finger${n}${k === 1 ? "" : k - 1}`;
}

/** The avatar's bones as a posable three.js hierarchy. */
export function makeRig(bones) {
  const rig = new Map();
  for (const { name, parent, translation, rotation } of bones) {
    const node = new THREE.Object3D();
    node.name = name;
    node.position.fromArray(translation);
    node.quaternion.fromArray(rotation);
    rig.get(parent)?.add(node);
    rig.set(name, node);
  }
  return rig;
}

const world = (node) => node.getWorldQuaternion(new THREE.Quaternion());

function loadCapture(file) {
  const bytes = fs.readFileSync(file);
  const scene = new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), "");
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(scene.animations[0]).play();
  const nodes = new Map();
  scene.traverse((o) => nodes.set(o.name, o));
  return {
    duration: scene.animations[0].duration,
    /** World rotations of every mapped bone at a time. */
    sample(time) {
      mixer.setTime(Math.min(time, scene.animations[0].duration - 1e-3));
      scene.updateMatrixWorld(true);
      return new Map(Object.entries(SOURCE).map(([name, source]) => [name, world(nodes.get(source))]));
    },
  };
}

/** Finds the fixed turn between the two skeletons from one clip that exists on both. */
export function calibrate(rig, file, referencePose) {
  const capture = loadCapture(file);
  const [first, later] = [capture.sample(0), capture.sample(capture.duration * 0.6)];
  const [ownFirst, ownLater] = [0, capture.duration * 0.6].map((t) => {
    referencePose(t).forEach((q, name) => rig.get(name).quaternion.copy(q));
    rig.get("Hips").updateMatrixWorld(true);
    return new Map(Object.keys(SOURCE).map((name) => [name, world(rig.get(name))]));
  });
  let best = { error: Infinity };
  for (const turn of axisTurns()) {
    let error = 0;
    for (const name of ["Spine2", "Head", "LeftArm", "RightForeArm", "LeftHand"]) {
      const moved = turn.clone().multiply(later.get(name)).multiply(first.get(name).clone().invert()).multiply(turn.clone().invert());
      error += moved.angleTo(ownLater.get(name).clone().multiply(ownFirst.get(name).clone().invert()));
    }
    if (error < best.error) best = { error, turn };
  }
  const offsets = new Map(Object.keys(SOURCE).map((name) => [name, best.turn.clone().multiply(first.get(name)).invert().multiply(ownFirst.get(name))]));
  return { ...best, offsets };
}

function* axisTurns() {
  const axes = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((a) => new THREE.Vector3(...a));
  for (const x of axes) for (const y of axes) {
    if (Math.abs(x.dot(y)) > 0.5) continue;
    yield new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
  }
}

/** Resamples a stretch of a capture to local rotations that loop cleanly. calm pulls the torso towards the `around` tracks. */
export function transfer(rig, file, { turn, offsets }, { from = 0, to, blend = 0.8, rate = FPS, calm = 0, around } = {}) {
  const capture = loadCapture(file);
  const end = Math.min(to ?? capture.duration, capture.duration);
  const local = (time) => {
    const sources = capture.sample(time);
    const worlds = new Map([...sources].map(([name, q]) => [name, turn.clone().multiply(q).multiply(offsets.get(name))]));
    return new Map([...worlds].map(([name, q]) => {
      const parent = rig.get(name).parent?.name;
      const own = parent ? worlds.get(parent).clone().invert().multiply(q) : q;
      if (calm && /^(Hips|Spine|Neck|Head)/.test(name)) own.slerp(new THREE.Quaternion().fromArray(around.get(name)[0]), calm);
      return [name, own];
    }));
  };
  const length = end - from - blend;
  const count = Math.round(length * rate);
  const times = Array.from({ length: count + 1 }, (_, i) => (i * length) / count);
  const poses = times.map((t) => {
    const pose = local(from + t);
    if (t >= blend) return pose;
    const tail = local(from + t + length);
    pose.forEach((q, name) => pose.set(name, tail.get(name).slerp(q, t / blend)));
    return pose;
  });
  poses[count] = poses[0];
  return { times, tracks: toTracks(poses) };
}

const { smoothstep } = THREE.MathUtils;

/** Keeps talking hands inside a waist-up view: an arm that drops or strays wide eases towards its resting pose. */
export function keepInView(rig, { times, tracks }, rest) {
  const poses = times.map((_, k) => {
    const pose = new Map([...tracks].map(([name, values]) => [name, new THREE.Quaternion().fromArray(values[k])]));
    pose.forEach((q, name) => rig.get(name).quaternion.copy(q));
    rig.get("Hips").updateMatrixWorld(true);
    for (const side of ["Left", "Right"]) {
      const wrist = rig.get(`${side}Hand`).getWorldPosition(new THREE.Vector3());
      const pull = Math.max(1 - smoothstep(wrist.y, 0.94, 1.18), 0.75 * smoothstep(Math.abs(wrist.x), 0.26, 0.5));
      for (const [name, [q]] of rest) if (name.startsWith(side)) pose.get(name).slerp(new THREE.Quaternion().fromArray(q), pull);
    }
    return pose;
  });
  return { times, tracks: toTracks(poses) };
}

function toTracks(poses) {
  return new Map([...poses[0].keys()].map((name) => {
    const values = [];
    let last = null;
    for (const pose of poses) {
      const q = pose.get(name).clone().normalize();
      if (last && last.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      values.push(q.toArray());
      last = q;
    }
    return [name, values];
  }));
}

const vector = (a) => new THREE.Vector3(...a);

/** Solves one arm so the wrist reaches a point, the elbow leans to a pole, and the hand faces as asked. */
export function solveArm(rig, side, { wrist, pole, fingers, palm, shrug = [0, 0, 0], curl = 0.25, thumb = 0.3, spread = 0.3 }) {
  const get = (part) => rig.get(`${side}${part}`);
  const at = (node) => node.getWorldPosition(new THREE.Vector3());
  const [clavicle, upper, fore, hand] = ["Shoulder", "Arm", "ForeArm", "Hand"].map(get);
  clavicle.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...shrug)));
  clavicle.updateWorldMatrix(true, true);
  const [root, target] = [at(upper), vector(wrist)];
  const [a, b] = [fore.position.length(), hand.position.length()];
  const reach = target.clone().sub(root);
  const d = Math.min(reach.length(), a + b - 0.002);
  const along = reach.normalize();
  const cos = (a * a + d * d - b * b) / (2 * a * d);
  const bend = vector(pole).sub(root);
  bend.addScaledVector(along, -bend.dot(along)).normalize();
  const elbow = root.clone().addScaledVector(along, a * cos).addScaledVector(bend, a * Math.sqrt(1 - cos * cos));
  const end = root.clone().addScaledVector(along, d);
  const upperX = elbow.clone().sub(root).normalize();
  const foreX = end.clone().sub(elbow).normalize();
  const hinge = upperX.clone().cross(foreX).normalize().negate();
  const setWorld = (node, q) => {
    node.quaternion.copy(world(node.parent).invert().multiply(q));
    node.updateWorldMatrix(false, true);
  };
  const basis = (x, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z));
  setWorld(upper, basis(upperX, hinge));
  setWorld(fore, basis(foreX, hinge));

  // Share the wrist twist with the forearm, as a real arm does.
  const rest = handFrame(rig, side);
  const f = vector(fingers).normalize();
  const p = vector(palm);
  p.addScaledVector(f, -p.dot(f)).normalize();
  const wanted = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, p, f.clone().cross(p))).multiply(rest);
  const relative = world(fore).invert().multiply(wanted);
  const twist = new THREE.Quaternion(relative.x, 0, 0, relative.w).normalize();
  const angle = 2 * Math.atan2(twist.x, twist.w);
  const wrapped = Math.atan2(Math.sin(angle - RELAXED_TWIST[side]), Math.cos(angle - RELAXED_TWIST[side]));
  fore.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), wrapped * 0.75));
  fore.updateWorldMatrix(false, true);
  setWorld(hand, wanted);

  for (const [finger, n] of Object.entries(FINGERS)) for (let k = 1; k <= 3; k++) {
    const bend = n ? (Array.isArray(curl) ? curl[n - 1] : curl) * (k === 1 ? 0.8 : 1) : 0.12;
    poseFinger(rig, side, finger, k, bend, -rig.get(`${side}Hand${finger}1`).userData.fan * (n ? 1 - spread : thumb));
  }
}

/** Bends one finger joint towards the palm. The first joint can also turn sideways, within the plane of the palm. */
export function poseFinger(rig, side, finger, joint, bend, turn = 0) {
  const node = rig.get(`${side}Hand${finger}${joint}`);
  const { straight, curlAxis, palmAxis } = node.userData;
  node.quaternion.copy(straight);
  if (joint === 1) node.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(palmAxis, turn));
  node.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(curlAxis, bend));
  node.updateWorldMatrix(false, true);
}

const RELAXED_TWIST = { Left: -Math.PI / 2, Right: Math.PI / 2 };

/** Rotation from hand bone space to the (fingers, palm) frame, measured on the rest pose. */
const frames = new Map();
export function measureHands(rig) {
  for (const side of ["Left", "Right"]) {
    const hand = rig.get(`${side}Hand`);
    const point = (name) => rig.get(`${side}Hand${name}`).getWorldPosition(new THREE.Vector3());
    const wrist = hand.getWorldPosition(new THREE.Vector3());
    const f = point("Middle1").sub(wrist).normalize();
    const across = point("Index1").sub(point("Pinky1"));
    across.addScaledVector(f, -across.dot(f)).normalize();
    const p = side === "Left" ? f.clone().cross(across) : across.clone().cross(f);
    const basis = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, p, f.clone().cross(p)));
    frames.set(side, world(hand).invert().multiply(basis).invert());
    for (const finger of Object.keys(FINGERS)) for (let k = 1; k <= 3; k++) {
      const node = rig.get(`${side}Hand${finger}${k}`);
      const toLocal = world(node).invert();
      const along = point(`${finger}2`).sub(point(`${finger}1`));
      along.addScaledVector(p, -along.dot(p)).normalize();
      node.userData = {
        straight: node.quaternion.clone(),
        palmAxis: p.clone().applyQuaternion(toLocal),
        curlAxis: along.clone().cross(p).normalize().applyQuaternion(toLocal),
        fan: Math.atan2(f.clone().cross(along).dot(p), f.dot(along)),
      };
    }
  }
}
const handFrame = (_, side) => frames.get(side).clone();
