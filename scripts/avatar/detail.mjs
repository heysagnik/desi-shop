// Surface detail: noise, height maps and the normal maps made from them.
import fs from "node:fs";
import sharp from "sharp";
import { rasterize, smoothstep } from "./mesh.mjs";

const hash = (x, y, z = 0) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Smooth 3D noise, -1..1. */
export function noise(x, y, z = 0) {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [x - i, y - j, z - k].map((t) => t * t * (3 - 2 * t));
  let sum = 0;
  for (let c = 0; c < 8; c++) {
    const [a, b, d] = [c & 1, (c >> 1) & 1, c >> 2];
    sum += hash(i + a, j + b, k + d) * (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w);
  }
  return sum * 2 - 1;
}

/** Where every texel sits on the body at rest. NaN where the mesh does not reach. */
export function bakePositions(mesh, width, height) {
  const out = new Float32Array(width * height * 3).fill(NaN);
  rasterize(mesh, width, height, (x, y, p) => out.set(p, (y * width + x) * 3));
  return out;
}

/** Blurs one channel with a box, twice, which is close enough to a Gaussian. */
export function blur(values, width, height, radius) {
  const pass = (from, lines, length, step, stride) => {
    const to = new Float32Array(from.length);
    for (let l = 0; l < lines; l++) {
      const at = (i) => from[l * stride + Math.min(length - 1, Math.max(0, i)) * step];
      let sum = 0;
      for (let i = -radius; i <= radius; i++) sum += at(i);
      for (let i = 0; i < length; i++) {
        to[l * stride + i * step] = sum / (2 * radius + 1);
        sum += at(i + radius + 1) - at(i - radius);
      }
    }
    return to;
  };
  let out = values;
  for (let k = 0; k < 2; k++) out = pass(pass(out, height, width, 1, width), width, height, width, 1);
  return out;
}

/** Presses a height map, in texels, into a normal map (+Y up). */
export function emboss(normal, height) {
  const { data, raw: { width, height: rows, channels } } = normal;
  const out = Buffer.alloc(width * rows * 3);
  for (let y = 0; y < rows; y++) for (let x = 0; x < width; x++) {
    const [l, r] = [Math.max(0, x - 1), Math.min(width - 1, x + 1)];
    const [t, b] = [Math.max(0, y - 1), Math.min(rows - 1, y + 1)];
    const i = (y * width + x) * channels;
    const nz = Math.max(0.2, data[i + 2] / 127.5 - 1);
    const nx = (data[i] / 127.5 - 1) / nz - (height[y * width + r] - height[y * width + l]) / 2;
    const ny = (data[i + 1] / 127.5 - 1) / nz + (height[b * width + x] - height[t * width + x]) / 2;
    const size = Math.hypot(nx, ny, 1);
    [nx, ny, 1].forEach((v, c) => (out[(y * width + x) * 3 + c] = Math.round((v / size) * 127.5 + 127.5)));
  }
  return { data: out, raw: { width, height: rows, channels: 3 } };
}

/** Writes the two fine tiles that repeat over skin and cloth: far finer than the big textures could hold. */
export async function writeTiles(folder) {
  const size = 512;
  const tile = async (name, at) => {
    const data = Buffer.alloc(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data[y * size + x] = Math.max(0, Math.min(255, at(x / size, y / size) * 255));
    await sharp(data, { raw: { width: size, height: size, channels: 1 } }).webp({ quality: 78 }).toFile(`${folder}/${name}.webp`);
    console.log(`${name}.webp`, `${(fs.statSync(`${folder}/${name}.webp`).size / 1024).toFixed(0)} kB`);
  };
  const wrap = (v, n) => ((v % n) + n) % n;
  // Skin: small plates with creases between them, and a pore where creases meet.
  await tile("skin", (u, v) => {
    const cells = 26;
    const [x, y] = [u * cells, v * cells];
    let [first, second] = [9, 9];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const [cx, cy] = [Math.floor(x) + i, Math.floor(y) + j];
      const [hx, hy] = [wrap(cx, cells), wrap(cy, cells)];
      const d = Math.hypot(cx + 0.15 + 0.7 * hash(hx, hy) - x, cy + 0.15 + 0.7 * hash(hx, hy, 7) - y);
      if (d < first) [first, second] = [d, first];
      else if (d < second) second = d;
    }
    const plate = smoothstep(0, 0.3, second - first);
    const [px, py] = [Math.floor(x), Math.floor(y)];
    const pore = hash(px, py, 3) > 0.45 ? smoothstep(0.24, 0.05, Math.hypot(px + 0.3 + 0.4 * hash(px, py, 4) - x, py + 0.3 + 0.4 * hash(px, py, 5) - y)) : 0;
    return 0.35 + 0.4 * plate - 0.35 * pore + 0.06 * hash(Math.floor(u * size), Math.floor(v * size), 9);
  });
  // Cotton: a plain weave of slightly uneven yarn.
  await tile("weave", (u, v) => {
    const threads = 32;
    const [x, y] = [u * threads, v * threads];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [warp, weft] = [Math.sin((x - i) * Math.PI), Math.sin((y - j) * Math.PI)];
    const over = (i + j) % 2 === 0;
    const slub = 0.75 + 0.25 * hash(i, over ? 0 : j, over ? 1 : 2);
    const yarn = over ? warp ** 0.7 * (0.45 + 0.55 * weft) : weft ** 0.7 * (0.45 + 0.55 * warp);
    const fibre = 0.08 * hash(Math.floor(u * size), Math.floor(v * size), 5);
    return 0.12 + 0.75 * yarn * slub + fibre;
  });
}
