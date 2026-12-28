import { add, cross, smoothNormals, sub, unit } from "./mesh.mjs";

const rigid = (joint, count) => Array.from({ length: count }, () => new Map([[joint, 1]]));

function frame(axis) {
  const side = unit(cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  return [side, cross(axis, side)];
}

function grid(columns, rows, at, joint) {
  const mesh = { p: [], n: [], uv: [], tris: [], morphs: {} };
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= columns; c++) {
    mesh.p.push(at(c / columns, r / rows));
    mesh.n.push([0, 0, 1]);
    mesh.uv.push([0, 0]);
    if (r < rows && c < columns) {
      const a = r * (columns + 1) + c;
      mesh.tris.push([a, a + 1, a + columns + 1], [a + 1, a + columns + 2, a + columns + 1]);
    }
  }
  mesh.skin = rigid(joint, mesh.p.length);
  return smoothNormals(mesh);
}

export function torus(centre, axis, radius, tube, joint, columns = 40, rows = 8) {
  const [a, b] = frame(axis);
  return grid(columns, rows, (u, v) => {
    const [t, k] = [u * Math.PI * 2, v * Math.PI * 2];
    const out = add(add([0, 0, 0], a, Math.cos(t)), b, Math.sin(t));
    return add(add(centre, out, radius + Math.cos(k) * tube), axis, -Math.sin(k) * tube);
  }, joint);
}

/** A sphere squashed along its axis: studs and buttons. */
export function bead(centre, axis, radius, depth, joint) {
  const [a, b] = frame(axis);
  return grid(16, 8, (u, v) => {
    const [t, k] = [u * Math.PI * 2, v * Math.PI];
    const ring = Math.sin(k) * radius;
    return add(add(add(centre, a, Math.cos(t) * ring), b, Math.sin(t) * ring), axis, -Math.cos(k) * depth);
  }, joint);
}

export const between = (a, b, distance) => add(a, unit(sub(b, a)), distance);
