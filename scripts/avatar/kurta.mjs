// Turns the short tee from the source avatar into a printed kurta: neckline, sleeves, skirt and a repeating block print.
import sharp from "sharp";
import { bakePositions, blur, emboss, noise } from "./detail.mjs";
import { add, blend, cross, dot, join, mix, pick, relax, smoothNormals, smoothstep, sub, subdivide, surface, unit, weld } from "./mesh.mjs";

const WRINKLES = 1024;
const TEXELS_PER_METRE = 820;
// Where each part sits in the kurta texture, as [u, v, width, height].
const SHEET = { top: [0.005, 0.005, 0.41, 0.965], skirt: [0.44, 0.02, 0.54, 0.3], sleeveL: [0.44, 0.36, 0.26, 0.2], sleeveR: [0.72, 0.36, 0.26, 0.2] };
const TEE = { u: [0.334, 0.667], v: [0, 0.777] };
const place = ([x, y, w, h], u, v) => [x + u * w, y + v * h];

const isTee = (t, m) => t.every((i) => m.uv[i][0] > 0.33 && m.uv[i][0] < 0.67 && m.uv[i][1] < 0.777);

/** Boundary loops as ordered lists of vertex ids. */
function loops(mesh) {
  const ids = weld(mesh.p);
  const edges = new Map();
  for (const t of mesh.tris) for (let e = 0; e < 3; e++) {
    const [a, b] = [t[e], t[(e + 1) % 3]];
    const k = [ids[a], ids[b]].sort((x, y) => x - y).join();
    edges.set(k, edges.has(k) ? null : [a, b]);
  }
  const next = new Map([...edges.values()].filter(Boolean).map(([a, b]) => [ids[a], [a, ids[b]]]));
  const out = [];
  while (next.size) {
    const loop = [];
    for (let at = next.keys().next().value; next.has(at);) {
      const [vertex, to] = next.get(at);
      next.delete(at);
      loop.push(vertex);
      at = to;
    }
    out.push(loop);
  }
  return out;
}

/** Grows new rings from a boundary loop. ring(position, step, index) returns { p, skin, uv }. */
function extrude(mesh, loop, steps, ring) {
  const part = { p: [], n: [], uv: [], skin: [], tris: [], morphs: {} };
  const count = loop.length + 1;
  for (let s = 0; s <= steps; s++) for (let i = 0; i < count; i++) {
    const v = loop[i % loop.length];
    const made = ring(mesh.p[v], s, i / loop.length, mesh.skin[v]);
    part.p.push(made.p);
    part.n.push([0, 0, 1]);
    part.uv.push(made.uv);
    part.skin.push(made.skin ?? mesh.skin[v]);
  }
  for (let s = 0; s < steps; s++) for (let i = 0; i < count - 1; i++) {
    const a = s * count + i;
    part.tris.push([a + 1, a, a + count], [a + 1, a + count, a + count + 1]);
  }
  return part;
}

function neckline(tee, loop, skinAt) {
  const steps = 4;
  const teeUv = (p, uv) => uv;
  return extrude(tee, loop, steps, (p, s, i, skin) => {
    const v = loop[Math.round(i * loop.length) % loop.length];
    const angle = Math.atan2(p[0], p[2] + 0.062);
    const front = (1 + Math.cos(angle)) / 2;
    const rim = [Math.sin(angle) * 0.0615, 1.4775 - 0.071 * front ** 1.6, -0.062 + Math.cos(angle) * (front > 0.5 ? 0.075 : 0.066)];
    const t = Math.min(1, s / (steps - 1));
    let at = mix(p, rim, t);
    const hit = skinAt(at);
    if (hit) {
      const lift = s === steps ? -0.002 : 0.0045;
      const clear = dot(sub(at, hit.at), hit.normal);
      at = add(at, hit.normal, s === 0 ? 0 : (lift - clear) * smoothstep(0, 0.7, t));
    }
    const centre = place(SHEET.top, 0.5, 0.548);
    return { p: at, skin: s > 1 && hit ? hit.skin : skin, uv: teeUv(p, mix(tee.uv[v], centre, 0.5 * Math.min(1, s / steps))) };
  });
}

function sleeve(tee, loop, side, armAt, bones) {
  const steps = 5;
  const axis = unit(sub(bones.elbow, bones.shoulder));
  const middle = blend(loop.map((v) => tee.p[v]), loop.map(() => 1 / loop.length));
  const end = 0.148;
  const radii = Array.from({ length: steps + 1 }, (_, s) => {
    const along = 0.05 + ((end - 0.05) * s) / steps;
    const centre = add(bones.shoulder, axis, along);
    const [a, b] = [unit(cross(axis, [0, 0, 1])), [0, 0, 1]];
    const hits = Array.from({ length: 12 }, (_, k) => armAt(add(add(centre, a, Math.cos(k * 0.5236) * 0.045), b, Math.sin(k * 0.5236) * 0.045))).filter(Boolean);
    return Math.max(0.045, hits.reduce((sum, hit) => sum + Math.hypot(...sub(hit.at, centre)), 0) / (hits.length || 1)) + 0.008 + (0.004 * s) / steps;
  });
  return extrude(tee, loop, steps, (p, s, i, skin) => {
    const start = dot(sub(p, bones.shoulder), axis);
    const along = start + ((end - start) * s) / steps;
    const centre = add(bones.shoulder, axis, along);
    const from = sub(p, add(middle, axis, dot(sub(p, middle), axis)));
    const hit = armAt(add(centre, unit(from), 0.045));
    const t = smoothstep(0, 0.6, s / steps);
    const at = s === 0 ? p : mix(add(p, axis, along - start), add(centre, unit(from), radii[s]), t);
    return { p: at, skin: s > 1 && hit ? hit.skin : skin, uv: place(SHEET[side > 0 ? "sleeveL" : "sleeveR"], i, s / steps) };
  });
}

function skirt(tee, loop) {
  const steps = 7;
  return extrude(tee, loop, steps, (p, s, i, skin) => {
    const t = s / steps;
    const angle = Math.atan2(p[0], p[2] + 0.02);
    const wave = Math.cos(angle * 7) * 0.007 * t;
    const target = [Math.sin(angle) * (0.196 + 0.03 * t + wave), 0.94 - 0.3 * t, -0.02 + Math.cos(angle) * (0.142 + 0.03 * t + wave)];
    const at = s === 0 ? p : mix([p[0], target[1], p[2]], target, smoothstep(0, 0.45, t));
    return { p: at, skin: s > 1 ? new Map([["Hips", 1]]) : skin, uv: place(SHEET.skirt, i, t) };
  });
}

export function buildKurta(source, head, arms, bones) {
  let tee = pick(source, isTee);
  tee.uv = tee.uv.map(([u, v]) => place(SHEET.top, (u - TEE.u[0]) / (TEE.u[1] - TEE.u[0]), (v - TEE.v[0]) / (TEE.v[1] - TEE.v[0])));
  // A kurta hangs from the bust, so ease the waist outwards.
  tee.p = tee.p.map((p, i) => {
    const waist = smoothstep(1.24, 1.08, p[1]) * smoothstep(0.24, 0.2, Math.abs(p[0]));
    const eased = [p[0] * (1 + 0.13 * waist), p[1], p[2] + Math.sign(p[2] + 0.02) * 0.012 * waist];
    return add(eased, tee.n[i], 0.003);
  });
  const skinAt = surface(head);
  const armAt = surface(arms);
  const edge = loops(tee).map((loop) => ({ loop, centre: blend(loop.map((v) => tee.p[v]), loop.map(() => 1 / loop.length)) }));
  const parts = edge.map(({ loop, centre }) => {
    if (centre[1] < 1) return skirt(tee, loop);
    if (Math.abs(centre[0]) > 0.1) return sleeve(tee, loop, Math.sign(centre[0]), armAt, bones[centre[0] > 0 ? "left" : "right"]);
    return neckline(tee, loop, skinAt);
  });
  const kurta = subdivide(smoothNormals(join(tee, ...parts)));
  // Melt the joins between the tee and the new parts, so shoulders and hips fold as one cloth.
  relax(kurta, 14, (p) => {
    const bone = bones[p[0] > 0 ? "left" : "right"];
    const along = dot(sub(p, bone.shoulder), unit(sub(bone.elbow, bone.shoulder)));
    const shoulder = p[1] > 1.2 && Math.abs(p[0]) > 0.12 ? smoothstep(-0.03, 0.005, along) * (0.35 + 0.65 * smoothstep(0.125, 0.095, along)) : 0;
    return Math.max(shoulder, smoothstep(0.8, 0.88, p[1]) * smoothstep(1.02, 0.97, p[1]));
  });
  return smoothNormals(subdivide(smoothNormals(kurta)));
}

const TILE = [4.3, 3.8];
const DENSITY = 1.25;

/** The print's position on the cloth, in centimetres, for a point near a reference point on the same panel. */
function clothPoint(p, panel, bones, near) {
  const unwrap = (angle) => angle + Math.round((near - angle) / (2 * Math.PI)) * 2 * Math.PI;
  if (panel === "sleeve") {
    const bone = bones[p[0] > 0 ? "left" : "right"];
    const axis = unit(sub(bone.elbow, bone.shoulder));
    const along = dot(sub(p, bone.shoulder), axis);
    const radial = sub(p, add(bone.shoulder, axis, along));
    const side = unit(cross(axis, [0, 0, 1]));
    const angle = unwrap(Math.atan2(dot(radial, side), dot(radial, cross(side, axis))));
    return { angle, s: angle * 5.2, t: along * 100 };
  }
  // Wrap the cloth around the body, but let it lie flat over the shoulders.
  const angle = unwrap(Math.atan2(p[0], (p[2] + 0.02) * 1.35));
  const flat = panel === "front" ? p[0] * 100 : Math.sign(near) * 48.7 - p[0] * 100;
  const wrapped = angle * 15.5;
  return { angle, s: wrapped + (flat - wrapped) * smoothstep(1.2, 1.34, p[1]), t: -p[1] * 100 };
}

/** Gives every panel its own seam-free print coordinates; the old sheet stays as a second set for the wrinkles. */
export function layPrint(mesh, bones) {
  const out = { p: [], n: [], uv: [], uv2: [], skin: [], tris: [], morphs: {} };
  const made = new Map();
  for (const t of mesh.tris) {
    const centre = blend(t.map((i) => mesh.p[i]), [1 / 3, 1 / 3, 1 / 3]);
    const facing = t.reduce((sum, i) => sum + mesh.n[i][2], 0);
    const bone = bones[centre[0] > 0 ? "left" : "right"];
    const along = dot(sub(centre, bone.shoulder), unit(sub(bone.elbow, bone.shoulder)));
    const panel = Math.abs(centre[0]) > 0.16 && along > 0 && centre[1] > 1.2 ? "sleeve" : facing > 0 ? "front" : "back";
    const { angle } = clothPoint(centre, panel, bones, 0);
    out.tris.push(t.map((i) => {
      const at = clothPoint(mesh.p[i], panel, bones, angle);
      const uv = [(at.s * DENSITY) / TILE[0], (at.t * DENSITY) / TILE[1]];
      const id = `${i}|${panel}|${uv.map((v) => v.toFixed(3))}`;
      if (!made.has(id)) {
        made.set(id, out.p.length);
        for (const k of ["p", "n", "skin"]) out[k].push(mesh[k][i]);
        out.uv.push(uv);
        out.uv2.push(mesh.uv[i]);
      }
      return made.get(id);
    }));
  }
  return out;
}

export const PLACKET = { top: 1.392, bottom: 1.165, half: 0.0145 };

/** The button strip: a second layer of cloth laid on the chest, with turned edges. */
export function buildPlacket(onKurta) {
  const [columns, rows] = [8, 48];
  const mesh = { p: [], n: [], uv: [], uv2: [], skin: [], tris: [], morphs: {} };
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= columns; c++) {
    const u = c / columns;
    const [x, y] = [(u * 2 - 1) * PLACKET.half, PLACKET.bottom + ((PLACKET.top - PLACKET.bottom) * r) / rows];
    const hit = chestAt(onKurta, x, y);
    const edge = c === 0 || c === columns || r === 0;
    mesh.p.push(add(hit.at, hit.normal, edge ? -0.0006 : 0.0019));
    mesh.n.push(hit.normal);
    mesh.uv.push([(x * 100 * DENSITY) / TILE[0], (-y * 100 * DENSITY) / TILE[1]]);
    mesh.uv2.push([0.999, 0.999]);
    mesh.skin.push(hit.skin);
    if (r < rows && c < columns) {
      const a = r * (columns + 1) + c;
      mesh.tris.push([a, a + 1, a + columns + 1], [a + 1, a + columns + 2, a + columns + 1]);
    }
  }
  return smoothNormals(mesh);
}

/** The front of the kurta straight ahead of (x, y). */
export function chestAt(onKurta, x, y) {
  let hit = [0.16, 0.13, 0.1, 0.07, 0.04].map((z) => onKurta([x, y, z])).find(Boolean);
  for (let k = 0; k < 8; k++) hit = onKurta([x, y, hit.at[2]]);
  return hit;
}

/** A leaf block print in the shop's own drawing, as one repeat of woven cotton. */
export async function printTile() {
  const leaf = (x, y, flip) => `<g transform="translate(${x} ${y}) scale(${flip} 1)" fill="none" stroke-linecap="round">
    <path d="M0 -1.5C.95 -.9 1 .5 .1 1.35C-.95 .7 -.95 -.75 0 -1.5Z" fill="#33829f" stroke="#a9cfd8" stroke-width=".13"/>
    <path d="M0 -1.12C.6 -.65 .64 .4 .07 1C-.6 .5 -.6 -.5 0 -1.12Z" stroke="#7fb4c3" stroke-width=".07" stroke-dasharray=".01 .16"/>
    <path d="M0 -.8V1.9M0 -.3L.32 -.55M0 .1L.36 -.15M0 .5L.28 .25M0 -.3L-.32 -.55M0 .1L-.36 -.15M0 .5L-.28 .25" stroke="#bcdbe1" stroke-width=".085"/>
    <path d="M0 1.75C.35 1.75 .6 1.5 .62 1.2M0 1.7C-.3 1.72 -.5 1.6 -.6 1.35" stroke="#7fb4c3" stroke-width=".08"/>
    <circle cx=".62" cy="1.12" r=".1" fill="#a9cfd8"/></g>`;
  const [w, h] = TILE;
  const [x1, x2] = [w / 4, (3 * w) / 4];
  const dots = [0, w / 2, w].map((x) => `<path d="M${x} 0V${h}" stroke="#5f9fb3" stroke-width=".09" stroke-dasharray=".01 ${h / 16 - 0.01}" stroke-linecap="round"/>`).join("");
  const [width, height] = [960, 848];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" width="${width}" height="${height}">
    <rect width="${w}" height="${h}" fill="#1f6684"/>${dots}${leaf(x1, h / 2, 1)}${leaf(x2, 0, -1)}${leaf(x2, h, -1)}</svg>`;
  const data = await sharp(Buffer.from(svg)).removeAlpha().raw().toBuffer();
  // The dye sits unevenly, as it does from a carved block: thin in places, soaked in others, along the yarn.
  const ground = [31, 102, 132];
  const wrap = (v, n) => [Math.cos((v / n) * 2 * Math.PI), Math.sin((v / n) * 2 * Math.PI)];
  for (let y = 0; y < height; y++) {
    const [cy, sy] = wrap(y, height);
    for (let x = 0; x < width; x++) {
      const [cx, sx] = wrap(x, width);
      const o = (y * width + x) * 3;
      const yarn = noise(cx * 60 + sx * 7, y * 0.9, 1) * 0.5 + noise(x * 0.9, cy * 60 + sy * 7, 2) * 0.5;
      const soak = noise(cx * 2.2 + 5, sx * 2.2 + cy * 2.2, sy * 2.2);
      const ink = Math.min(1, Math.abs(data[o] - ground[0]) / 60);
      const worn = ink * Math.max(0, 0.13 + 0.3 * soak + 0.3 * yarn);
      for (let c = 0; c < 3; c++) data[o + c] = Math.max(0, Math.min(255, (data[o + c] + (ground[c] - data[o + c]) * worn) * (1 + 0.085 * yarn + 0.05 * soak)));
    }
  }  return sharp(data, { raw: { width, height, channels: 3 } }).webp({ quality: 86 }).toBuffer();
}

/** A narrow turned edge along the neckline and both sleeve hems, so the cloth has thickness. */
export function buildPiping(cloth) {
  const around = 8;
  const mesh = { p: [], n: [], uv: [], uv2: [], skin: [], tris: [], morphs: {} };
  for (const loop of loops(cloth)) {
    if (loop.some((v) => cloth.p[v][1] < 1)) continue;
    const count = loop.length;
    const [base, radius] = [mesh.p.length, 0.0017];
    for (let i = 0; i <= count; i++) {
      const [before, here, after] = [i - 2 + count, i, i + 2].map((k) => cloth.p[loop[k % count]]);
      const along = unit(sub(after, before));
      const side = unit(cross(along, cloth.n[loop[i % count]]));
      const up = cross(side, along);
      for (let k = 0; k <= around; k++) {
        const t = (k / around) * 2 * Math.PI;
        const out = add(add([0, 0, 0], side, Math.cos(t)), up, Math.sin(t));
        mesh.p.push(add(here, out, radius));
        mesh.n.push(out);
        // A plain spot of the print, and of the wrinkle sheet.
        mesh.uv.push([0.25, 0.03]);
        mesh.uv2.push([0.999, 0.999]);
        mesh.skin.push(cloth.skin[loop[i % count]]);
        if (i < count && k < around) {
          const a = base + i * (around + 1) + k;
          mesh.tris.push([a, a + 1, a + around + 1], [a + 1, a + around + 2, a + around + 1]);
        }
      }
    }
  }
  return mesh;
}

/** How far the cloth stands out from its smooth shape at a point, in metres. */
function fold(x, y, z, bones) {
  const bone = bones[x > 0 ? "left" : "right"];
  const axis = unit(sub(bone.elbow, bone.shoulder));
  const from = sub([x, y, z], bone.shoulder);
  const along = dot(from, axis);
  const angle = Math.atan2(x, z + 0.02);
  if (Math.abs(x) > 0.16 && along > 0 && y > 1.2) {
    // Sleeves: slack folds running down and round, and a stitched hem.
    const across = Math.atan2(dot(from, cross(axis, [0, 0, 1])), from[2]);
    const slack = noise(Math.cos(across + along * 9) * 1.7, Math.sin(across + along * 9) * 1.7, along * 13 + (x > 0 ? 0 : 7));
    return 0.0062 * slack * smoothstep(0, 0.05, along) - 0.0009 * Math.exp(-(((along - 0.137) / 0.0016) ** 2));
  }
  // Pulled threads of cloth fanning out from each armpit over the chest.
  const [px, py] = [Math.abs(x) - 0.152, y - 1.31];
  const reach = Math.hypot(px, py);
  const fan = noise(Math.atan2(py, px) * 4.2 + (x > 0 ? 0 : 11), z > -0.02 ? 1.5 : 8.5) * smoothstep(0.015, 0.05, reach) * smoothstep(0.17, 0.06, reach);
  // Soft creases at the waist, deeper at the sides.
  const waist = smoothstep(1.0, 1.08, y) * smoothstep(1.24, 1.14, y) * (0.35 + 0.65 * smoothstep(0.03, 0.13, Math.abs(x)));
  const crease = noise(angle * 1.1, y * 30 + Math.abs(x) * 26, x > 0 ? 3 : 5);
  // Below the hips the skirt hangs in long drapes.
  const drape = noise(Math.cos(angle) * 4.6, Math.sin(angle) * 4.6, y * 1.6) * smoothstep(1.06, 0.86, y);
  return 0.0058 * fan + 0.0056 * crease * waist + 0.0095 * drape;
}

/** The tee's own wrinkles on the kurta sheet, with folds worked out in 3D so they run across the seams. */
export async function bakeKurtaNormal(bodyNormal, kurta, bones) {
  const size = WRINKLES;
  const box = SHEET.top.map((v) => Math.round(v * size));
  const top = await sharp(bodyNormal.data, { raw: bodyNormal.raw })
    .extract({ left: Math.round(TEE.u[0] * bodyNormal.raw.width), top: 0, width: Math.round((TEE.u[1] - TEE.u[0]) * bodyNormal.raw.width), height: Math.round(TEE.v[1] * bodyNormal.raw.height) })
    .resize(box[2], box[3], { fit: "fill" }).png().toBuffer();
  const base = await sharp({ create: { width: size, height: size, channels: 3, background: "#8080ff" } }).composite([{ input: top, left: box[0], top: box[1] }]).removeAlpha().raw().toBuffer();
  const place = bakePositions({ ...kurta, uv: kurta.uv2 }, size, size);
  const height = new Float32Array(size * size);
  for (let i = 0; i < height.length; i++) if (!Number.isNaN(place[i * 3])) height[i] = fold(place[i * 3], place[i * 3 + 1], place[i * 3 + 2], bones) * TEXELS_PER_METRE;
  const normal = emboss({ data: base, raw: { width: size, height: size, channels: 3 } }, blur(height, size, size, 1));
  return sharp(normal.data, { raw: normal.raw }).webp({ quality: 84 }).toBuffer();
}