// Shapes the arms and binds them to the helper joints of components/avatar/limbs.ts.
import { ROLLS } from "../../components/avatar/limbs.ts";
import { add, cross, dot, mix, smoothNormals, smoothstep, sub, unit } from "./mesh.mjs";

const BEND = 0.045;
const WRIST = 0.024;
const bell = (x, centre, width) => Math.exp(-(((x - centre) / width) ** 2));

/** Distances along one arm: `s` from the elbow's middle plane, `along` down the forearm. */
function measure({ shoulder, elbow, wrist }) {
  const upper = unit(sub(elbow, shoulder));
  const fore = unit(sub(wrist, elbow));
  const middle = unit(add(upper, fore));
  return { elbow, upper, fore, length: Math.hypot(...sub(wrist, elbow)), at: (p) => ({ s: dot(sub(p, elbow), middle), along: dot(sub(p, elbow), fore) }) };
}

/** The share of each joint at a point, going down the arm. */
function shares(side, arm, p) {
  const { s, along } = arm.at(p);
  const inside = smoothstep(0.2, -0.75, dot(unit(sub(p, add(arm.elbow, s < 0 ? arm.upper : arm.fore, s < 0 ? dot(sub(p, arm.elbow), arm.upper) : along))), unit(sub(arm.upper, arm.fore))));
  // The fold on the inside is softer than the bone on the outside.
  const width = BEND * (1 + 0.45 * inside);
  const bend = (w) => [[`${side}Elbow`, w * (1 - inside)], [`${side}Crease`, w * inside]];
  if (s < 0) {
    const w = smoothstep(-width, 0, s);
    return [[`${side}Arm`, 1 - w], ...bend(w)];
  }
  const roll = Math.min(1, Math.max(0, (along - BEND) / (arm.length - BEND - 0.03))) * (ROLLS - 1);
  const first = Math.min(ROLLS - 2, Math.floor(roll));
  const below = [[`${side}Roll${first}`, 1 - (roll - first)], [`${side}Roll${first + 1}`, roll - first]];
  if (s < width) {
    const w = smoothstep(0, width, s);
    return [...bend(1 - w), ...below.map(([j, v]) => [j, v * w])];
  }
  const [near, far] = [smoothstep(-WRIST, 0, along - arm.length), smoothstep(0, WRIST, along - arm.length)];
  return [...below.map(([j, v]) => [j, v * (1 - near)]), [`${side}Wrist`, near - far], [`${side}Hand`, far]];
}

/** Hands the skin of the arm bones over to the helper joints. Fingers keep their own weights. */
export function spreadBends(mesh, armBones) {
  const arms = { Left: measure(armBones.left), Right: measure(armBones.right) };
  mesh.skin = mesh.skin.map((weights, i) => {
    const out = new Map();
    const give = (joint, w) => w > 1e-4 && out.set(joint, (out.get(joint) ?? 0) + w);
    for (const [joint, w] of weights) {
      const [, side, part] = joint.match(/^(Left|Right)(Arm|ForeArm|Hand)$/) ?? [];
      if (part) for (const [to, share] of shares(side, arms[side], mesh.p[i])) give(to, share * w);
      else give(joint, w);
    }
    return out;
  });
  return mesh;
}

/** Slimmer at the elbow and wrist, fuller over the muscle below the elbow, with the bony points put back. */
export function sculptArms(mesh, armBones, hands, fingers) {
  mesh.p = mesh.p.map((p, i) => {
    const side = p[0] > 0 ? "left" : "right";
    const bones = armBones[side];
    const arm = measure(bones);
    const { palm, thumb } = hands[side];
    const { s, along } = arm.at(p);

    const finger = fingers[side].find(({ joint }) => (mesh.skin[i].get(joint) ?? 0) > 0.5);
    if (finger) return slimFinger(p, finger);
    if (along > arm.length + 0.03) return p;

    const [origin, axis] = s < 0 ? [bones.elbow, arm.upper] : [bones.elbow, arm.fore];
    const centre = add(origin, axis, dot(sub(p, origin), axis));
    const out = sub(p, centre);
    const way = unit(out);
    const down = along / arm.length;
    const slim = s < 0
      ? 0.93 - 0.03 * bell(s, 0, 0.03)
      : 0.9 + 0.075 * bell(down, 0.26, 0.17) - 0.045 * bell(down, 0.74, 0.22) + 0.1 * smoothstep(0.96, 1.12, down);
    let at = add(centre, out, slim);
    // Brachioradialis on the thumb side, the flexors on the inside.
    at = add(at, way, 0.0035 * bell(along, 0.055, 0.035) * Math.max(0, dot(way, thumb)) ** 2);
    at = add(at, way, 0.002 * bell(along, 0.075, 0.04) * Math.max(0, dot(way, unit(add(palm, thumb, -0.6)))) ** 2);
    // The point of the elbow, and the knob of the ulna by the wrist.
    const point = unit(sub(arm.upper, arm.fore));
    at = add(at, point, 0.004 * bell(s, 0.002, 0.016) * Math.max(0, dot(way, point)) ** 4);
    const knob = unit(add(add([0, 0, 0], palm, -0.75), thumb, -0.65));
    return add(at, knob, 0.0022 * bell(along, arm.length - 0.012, 0.009) * Math.max(0, dot(way, knob)) ** 5);
  });
  return smoothNormals(mesh);
}

/** Finger joints as lines, so their skin can be drawn in around them. */
function slimFinger(p, { from, to, rank }) {
  const axis = unit(sub(to, from));
  const along = dot(sub(p, from), axis) / Math.hypot(...sub(to, from));
  const centre = add(from, sub(to, from), along);
  return mix(p, centre, 0.035 + 0.03 * Math.min(1.6, Math.max(0, rank + along - 0.3)));
}

/** The palm and thumb directions at rest, from the knuckles. */
export function handDirections(at) {
  return Object.fromEntries(["Left", "Right"].map((side) => {
    const fore = unit(sub(at(`${side}HandMiddle1`), at(`${side}Hand`)));
    const across = sub(at(`${side}HandIndex1`), at(`${side}HandPinky1`));
    const thumb = unit(add(across, fore, -dot(across, fore)));
    return [side.toLowerCase(), { thumb, palm: side === "Left" ? cross(fore, thumb) : cross(thumb, fore) }];
  }));
}

export function fingerLines(at) {
  return Object.fromEntries(["Left", "Right"].map((side) => [side.toLowerCase(), ["Index", "Middle", "Ring", "Pinky"].flatMap((finger) => {
    const joints = [1, 2, 3].map((k) => at(`${side}Hand${finger}${k}`));
    const tip = add(joints[2], sub(joints[2], joints[1]), 0.9);
    return [...joints, tip].slice(0, 3).map((from, rank) => ({ joint: `${side}Hand${finger}${rank + 1}`, from, to: [...joints, tip][rank + 1], rank }));
  })]));
}
