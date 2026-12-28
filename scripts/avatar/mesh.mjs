// Plain-array triangle meshes: read from glTF, reshape, write back.

const key = (p, i) => `${Math.round(p[3 * i] * 2e4)},${Math.round(p[3 * i + 1] * 2e4)},${Math.round(p[3 * i + 2] * 2e4)}`;

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => add([0, 0, 0], a, 1 / (Math.hypot(...a) || 1));
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function readMesh(doc, nodeName, morphNames = []) {
  const node = doc.getRoot().listNodes().find((n) => n.getName() === nodeName);
  const prim = node.getMesh().listPrimitives()[0];
  const joints = node.getSkin().listJoints().map((j) => j.getName());
  const rows = (accessor) => Array.from({ length: accessor.getCount() }, (_, i) => accessor.getElement(i, []));
  const names = node.getMesh().getExtras().targetNames ?? [];
  const targets = prim.listTargets();
  const weights = rows(prim.getAttribute("WEIGHTS_0"));
  return {
    p: rows(prim.getAttribute("POSITION")),
    n: rows(prim.getAttribute("NORMAL")),
    uv: rows(prim.getAttribute("TEXCOORD_0")),
    skin: rows(prim.getAttribute("JOINTS_0")).map((js, i) => new Map(js.map((j, k) => [joints[j], weights[i][k]]).filter(([, w]) => w > 0))),
    tris: chunk(Array.from(prim.getIndices().getArray()), 3),
    morphs: Object.fromEntries(morphNames.filter((m) => names.includes(m)).map((m) => [m, rows(targets[names.indexOf(m)].getAttribute("POSITION"))])),
  };
}

const chunk = (list, size) => Array.from({ length: list.length / size }, (_, i) => list.slice(i * size, (i + 1) * size));

/** Keeps the triangles that pass, dropping unused vertices. */
export function pick(mesh, test) {
  const map = new Map();
  const tris = mesh.tris.filter((t) => test(t, mesh)).map((t) => t.map((i) => map.get(i) ?? map.set(i, map.size).get(i)));
  const order = [...map.keys()];
  const take = (list) => order.map((i) => list[i]);
  return {
    p: take(mesh.p), n: take(mesh.n), uv: take(mesh.uv), skin: take(mesh.skin), tris,
    morphs: Object.fromEntries(Object.entries(mesh.morphs).map(([k, v]) => [k, take(v)])),
  };
}

export function join(...meshes) {
  const out = { p: [], n: [], uv: [], uv2: [], skin: [], tris: [], morphs: {} };
  for (const m of meshes) {
    const base = out.p.length;
    out.p.push(...m.p);
    out.n.push(...m.n);
    out.uv.push(...m.uv);
    if (m.uv2) out.uv2.push(...m.uv2);
    out.skin.push(...m.skin);
    out.tris.push(...m.tris.map((t) => t.map((i) => i + base)));
  }
  if (!out.uv2.length) delete out.uv2;
  return out;
}

/** Group id per vertex: vertices split by UV seams share one id. */
export function weld(p) {
  const ids = new Map();
  const flat = p.flat();
  return p.map((_, i) => {
    const k = key(flat, i);
    return ids.get(k) ?? ids.set(k, ids.size).get(k);
  });
}

export function smoothNormals(mesh) {
  const ids = weld(mesh.p);
  const sums = [];
  for (const [a, b, c] of mesh.tris) {
    const face = cross(sub(mesh.p[b], mesh.p[a]), sub(mesh.p[c], mesh.p[a]));
    for (const i of [a, b, c]) sums[ids[i]] = add(sums[ids[i]] ?? [0, 0, 0], face);
  }
  mesh.n = ids.map((id, i) => (sums[id] ? unit(sums[id]) : mesh.n[i]));
  return mesh;
}

const mixSkin = (a, b) => {
  const out = new Map();
  for (const m of [a, b]) for (const [j, w] of m) out.set(j, (out.get(j) ?? 0) + w / 2);
  return out;
};

/** Splits every triangle in four, bulging edges along the vertex normals (PN triangles) so silhouettes round off. */
export function subdivide(mesh) {
  const ids = weld(mesh.p);
  const soft = [];
  mesh.n.forEach((n, i) => (soft[ids[i]] = add(soft[ids[i]] ?? [0, 0, 0], n)));
  const normal = ids.map((id) => unit(soft[id]));
  const out = { ...mesh, p: [...mesh.p], n: [...mesh.n], uv: [...mesh.uv], skin: [...mesh.skin], morphs: {}, tris: [] };
  for (const k in mesh.morphs) out.morphs[k] = [...mesh.morphs[k]];
  const mids = new Map();
  const mid = (a, b) => {
    const k = a < b ? `${a}_${b}` : `${b}_${a}`;
    const known = mids.get(k);
    if (known !== undefined) return known;
    const [pa, pb] = [mesh.p[a], mesh.p[b]];
    const ba = add(mix(pa, pb, 1 / 3), normal[a], -dot(sub(pb, pa), normal[a]) / 3);
    const ab = add(mix(pb, pa, 1 / 3), normal[b], -dot(sub(pa, pb), normal[b]) / 3);
    const i = out.p.push([0, 1, 2].map((d) => (pa[d] + pb[d]) / 8 + (3 / 8) * (ba[d] + ab[d]))) - 1;
    out.n.push(unit(mix(mesh.n[a], mesh.n[b], 0.5)));
    out.uv.push(mix(mesh.uv[a], mesh.uv[b], 0.5));
    out.skin.push(mixSkin(mesh.skin[a], mesh.skin[b]));
    for (const m in mesh.morphs) out.morphs[m].push(mix(mesh.morphs[m][a], mesh.morphs[m][b], 0.5));
    mids.set(k, i);
    return i;
  };
  for (const [a, b, c] of mesh.tris) {
    const [x, y, z] = [mid(a, b), mid(b, c), mid(c, a)];
    out.tris.push([a, x, z], [x, b, y], [z, y, c], [x, y, z]);
  }
  return out;
}

/** Laplacian smoothing of positions and skin weights, scaled per vertex by strength(position). */
export function relax(mesh, iterations, strength, { weights = true } = {}) {
  const ids = weld(mesh.p);
  const count = Math.max(...ids) + 1;
  const around = Array.from({ length: count }, () => new Set());
  for (const t of mesh.tris) for (let e = 0; e < 3; e++) {
    const [a, b] = [ids[t[e]], ids[t[(e + 1) % 3]]];
    if (a === b) continue;
    around[a].add(b);
    around[b].add(a);
  }
  let p = [], skin = [];
  ids.forEach((id, i) => ((p[id] = mesh.p[i]), (skin[id] = mesh.skin[i])));
  const amount = p.map((v) => strength(v) * 0.6);
  for (let k = 0; k < iterations; k++) {
    const [oldP, oldSkin] = [p, skin];
    p = oldP.map((v, i) => (amount[i] > 0.001 ? mix(v, blend([...around[i]].map((j) => oldP[j]), [...around[i]].map(() => 1 / around[i].size)), amount[i]) : v));
    if (weights) skin = oldSkin.map((w, i) => (amount[i] > 0.001 ? averageSkin(w, [...around[i]].map((j) => oldSkin[j]), amount[i]) : w));
  }
  mesh.p = ids.map((id) => p[id]);
  mesh.skin = ids.map((id) => skin[id]);
  return mesh;
}

function averageSkin(own, others, amount) {
  const out = new Map([...own].map(([j, w]) => [j, w * (1 - amount)]));
  for (const other of others) for (const [j, w] of other) out.set(j, (out.get(j) ?? 0) + (w * amount) / others.length);
  return out;
}

/** Closest point on a mesh surface, with its smooth normal and skin weights. */
export function surface(mesh) {
  const cells = new Map();
  const size = 0.03;
  const cell = (p) => p.map((v) => Math.floor(v / size));
  mesh.tris.forEach((t, i) => {
    const box = t.map((v) => cell(mesh.p[v]));
    const lo = [0, 1, 2].map((d) => Math.min(...box.map((b) => b[d])));
    const hi = [0, 1, 2].map((d) => Math.max(...box.map((b) => b[d])));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
      const k = `${x},${y},${z}`;
      (cells.get(k) ?? cells.set(k, []).get(k)).push(i);
    }
  });
  return (point, reach = 2) => {
    const [cx, cy, cz] = cell(point);
    let best = { distance: Infinity };
    for (let x = -reach; x <= reach; x++) for (let y = -reach; y <= reach; y++) for (let z = -reach; z <= reach; z++) {
      for (const i of cells.get(`${cx + x},${cy + y},${cz + z}`) ?? []) {
        const t = mesh.tris[i];
        const w = closestBarycentric(point, ...t.map((v) => mesh.p[v]));
        const at = blend(t.map((v) => mesh.p[v]), w);
        const distance = Math.hypot(...sub(point, at));
        if (distance < best.distance) best = { distance, at, tri: t, w };
      }
    }
    if (!best.tri) return null;
    return { ...best, normal: unit(blend(best.tri.map((v) => mesh.n[v]), best.w)), skin: mesh.skin[best.tri[best.w.indexOf(Math.max(...best.w))]] };
  };
}

export const blend = (vs, w) => vs[0].map((_, d) => vs.reduce((s, v, k) => s + v[d] * w[k], 0));

function closestBarycentric(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return [1 - d1 / (d1 - d3), d1 / (d1 - d3), 0];
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return [1 - d2 / (d2 - d6), 0, d2 / (d2 - d6)];
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + d5 - d6);
    return [0, 1 - w, w];
  }
  const k = 1 / (va + vb + vc);
  return [1 - (vb + vc) * k, vb * k, vc * k];
}

/** Calls paint(x, y, position, normal) for every texel the mesh covers, plus a small gutter. */
export function rasterize(mesh, width, height, paint) {
  const gutter = 2;
  for (const t of mesh.tris) {
    const q = t.map((i) => [mesh.uv[i][0] * width, mesh.uv[i][1] * height]);
    const area = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
    if (Math.abs(area) < 1e-9) continue;
    const xs = q.map((v) => v[0]), ys = q.map((v) => v[1]);
    const edges = [0, 1, 2].map((k) => Math.hypot(q[(k + 1) % 3][0] - q[(k + 2) % 3][0], q[(k + 1) % 3][1] - q[(k + 2) % 3][1]));
    for (let y = Math.max(0, Math.floor(Math.min(...ys)) - 2); y <= Math.min(height - 1, Math.max(...ys) + 2); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(...xs)) - 2); x <= Math.min(width - 1, Math.max(...xs) + 2); x++) {
        const [px, py] = [x + 0.5, y + 0.5];
        const b = ((px - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (py - q[0][1])) / area;
        const c = ((q[1][0] - q[0][0]) * (py - q[0][1]) - (px - q[0][0]) * (q[1][1] - q[0][1])) / area;
        const w = [1 - b - c, b, c];
        if (w.some((v, k) => (v * Math.abs(area)) / edges[k] < -gutter)) continue;
        paint(x, y, blend(t.map((i) => mesh.p[i]), w), blend(t.map((i) => mesh.n[i]), w), Math.min(...w) >= 0);
      }
    }
  }
}
