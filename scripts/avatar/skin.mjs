// Regrades the source skin, hair and eyes, and swaps the silver jewellery for gold.
import sharp from "sharp";
import { bakePositions, blur, emboss, noise } from "./detail.mjs";
import { mix, rasterize, smoothstep } from "./mesh.mjs";

const luminance = ([r, g, b]) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;

function eachPixel(image, change) {
  const { data, raw: { width, height, channels } } = image;
  const out = Buffer.from(data);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const o = (y * width + x) * channels;
    const colour = change([data[o], data[o + 1], data[o + 2]], (x + 0.5) / width, (y + 0.5) / height, data[o + 3]);
    for (let c = 0; c < 3; c++) out[o + c] = Math.max(0, Math.min(255, colour[c]));
  }
  return { data: out, raw: image.raw };
}

const toWebp = (image, width, quality) => sharp(image.data, { raw: image.raw }).resize({ width, kernel: "lanczos3" }).webp({ quality, alphaQuality: 90 }).toBuffer();

/** Fair, warm skin: what the average skin texel of every texture becomes, so face, neck, arms and hands match. */
const FAIR = [236, 194, 168];

/** Keeps the source's own variation around the new tone, with its flushed reds calmed a little. */
function gradeSkin(c, average) {
  const [r, g, b] = c.map((v, k) => (v / average[k]) ** 0.82);
  const calm = Math.max(0, r / g - 1.06) * 0.6;
  return [FAIR[0] * (r - calm), FAIR[1] * g, FAIR[2] * b];
}

/** Blood under the skin: patches a few millimetres wide, warmer or cooler than their surroundings. */
function mottle(c, x, y, z) {
  if (Number.isNaN(x)) return c;
  const [broad, fine] = [noise(x * 95, y * 95, z * 95), noise(x * 300, y * 300, z * 300)];
  const [warm, light] = [broad * 0.6 + fine * 0.4, noise(x * 170 + 9, y * 170, z * 170)];
  return [c[0] * (1 + 0.006 * warm + 0.012 * light), c[1] * (1 - 0.026 * warm + 0.014 * light), c[2] * (1 - 0.024 * warm + 0.012 * light)];
}

const luminances = ({ data, raw: { width, height, channels } }) => Float32Array.from({ length: width * height }, (_, i) => luminance([data[i * channels], data[i * channels + 1], data[i * channels + 2]]));

/** The fine relief hidden in a photograph: what is left of its brightness once the broad shading is gone. */
function relief(image, radius) {
  const { width, height } = image.raw;
  const own = luminances(image);
  const broad = blur(own, width, height, radius);
  return own.map((v, i) => v - broad[i]);
}
/** Near-black with the strands' own light kept, so it does not flatten into a cap. */
const gradeHair = (c, strand = 0) => {
  const l = 255 * Math.max(0, luminance(c) + strand * 0.9) ** 0.9;
  return [l * 0.68 + 3, l * 0.55 + 2, l * 0.48 + 2];
};

/** Forehead to chin in the head texture, for the average skin colour. */
const FACE = [0.42, 0.16, 0.58, 0.5];

const near = (u, v, cu, cv, ru, rv) => 1 - Math.min(1, Math.hypot((u - cu) / ru, (v - cv) / rv));

export async function headColour(image, mesh) {
  const { width, height } = image.raw;
  const scalp = new Float32Array(width * height);
  // The centre parting is placed on the head in 3D, because the texture splits along it.
  const covered = new Uint8Array(width * height);
  rasterize(mesh, width, height, (x, y, p) => {
    covered[y * width + x] = 1;
    if (p[1] > 1.688 && p[2] > -0.045) {
      const comb = 0.6 + 0.4 * Math.sin(p[2] * 2100 + Math.sin(p[2] * 670) * 2);
      const away = Math.abs(p[0] + Math.sin(p[2] * 60) * 0.0005);
      scalp[y * width + x] = smoothstep(0.0034 * comb + 0.0006, 0.0002, away) * smoothstep(-0.045, -0.005, p[2]);
    }
  });
  // The lids are drawn as a dark crease while the eye is open; find them by how far a blink moves them.
  const lids = new Float32Array(width * height);
  const drop = mesh.morphs.eyeBlink;
  const furthest = [-1, 1].map((side) => Math.max(...drop.map((d, i) => (mesh.p[i][0] * side > 0 ? -d[1] : 0))));
  rasterize({ ...mesh, n: drop }, width, height, (x, y, p, moved) => {
    const share = -moved[1] / furthest[p[0] > 0 ? 1 : 0];
    lids[y * width + x] = smoothstep(0.06, 0.2, share) * (1 + 0.35 * smoothstep(0.45, 0.95, share) + 0.65 * smoothstep(0.955, 0.99, share));
  });
  const average = mean(image, FACE);
  const place = bakePositions(mesh, width, height);
  const fine = relief(image, 7);
  const lidTone = [FAIR[0] * 0.93, FAIR[1] * 0.87, FAIR[2] * 0.85];
  const graded = eachPixel(image, (c, u, v) => {
    // The gap beside the parting bleeds into it when the texture is filtered.
    if (v < 0.11 && !covered[Math.floor(v * height) * width + Math.floor(u * width)]) return [58, 40, 32];
    const mouth = u < 0.2 && v > 0.6;
    if (mouth) return c.map((x) => x * 0.92);
    const i = Math.floor(v * height) * width + Math.floor(u * width);
    const l = luminance(c);
    const metal = Math.max(...c) - Math.min(...c) < 26 && l > 0.3;
    const chain = v > 0.595 && v < 0.715 && u > 0.195 && u < 0.805;
    const stud = Math.max(near(u, v, 0.255, 0.389, 0.012, 0.012), near(u, v, 0.745, 0.389, 0.012, 0.012)) > 0;
    if (metal && (chain || stud)) return [l * 300, l * 222, l * 112];
    const eyes = Math.max(near(u, v, 0.43, 0.272, 0.06, 0.042), near(u, v, 0.57, 0.272, 0.06, 0.042));
    const brows = Math.max(near(u, v, 0.437, 0.246, 0.05, 0.02), near(u, v, 0.563, 0.246, 0.05, 0.02));
    const skinness = lids[i] > 0.5 ? 1 : smoothstep(0.24, 0.46, l);
    let skin = gradeSkin(c, average);
    if (eyes > 0) {
      // Out goes the source's pink eye shadow.
      const shade = (luminance(skin) / luminance(FAIR)) ** 0.8;
      skin = mix(skin, FAIR.map((f, k) => f * shade * [1, 0.965, 0.94][k]), Math.min(1, eyes * 1.6) * 0.8);
    }
    if (brows > 0) {
      const depth = smoothstep(0.68, 0.4, l) * Math.min(1, brows * 2.5);
      skin = mix(skin, [62, 42, 33], depth * (0.62 + 2 * Math.max(-0.1, Math.min(0.1, -fine[i]))));
    }
    // Cheeks, nose and chin carry more blood than the rest of the face.
    const flush = Math.max(near(u, v, 0.4, 0.375, 0.085, 0.07), near(u, v, 0.6, 0.375, 0.085, 0.07), 0.7 * near(u, v, 0.5, 0.352, 0.035, 0.03), 0.4 * near(u, v, 0.5, 0.47, 0.06, 0.03));
    skin = mix(skin, [skin[0] * 1.005, skin[1] * 0.885, skin[2] * 0.89], 0.62 * smoothstep(0, 0.9, flush));
    skin = mottle(skin, ...place.subarray(i * 3, i * 3 + 3));
    const lid = lids[i];
    skin = mix(skin, lidTone, Math.min(1, lid));
    const lips = smoothstep(1.46, 1.56, c[0] / (c[1] + 1)) * smoothstep(0, 0.35, near(u, v, 0.5, 0.407, 0.062, 0.027));
    if (lips > 0) {
      const line = 1 + Math.max(-0.12, Math.min(0.08, fine[i])) * 2.2;
      skin = mix(skin, [c[0] * 0.92 * line, c[1] * 0.76 * line, c[2] * 0.8 * line], lips * 0.85);
    }
    if (lid > 1) skin = mix(skin, [34, 20, 16], (lid - 1) * 0.85);
    const part = scalp[i] * 0.5;
    return mix(mix(gradeHair(c, fine[i]), skin, skinness), [186, 146, 120], part * (1 - skinness));
  });
  return toWebp(graded, 2048, 86);
}

/** Roughness in the green channel, from the source's specular map. Hair is glossier than skin. */
export async function headRoughness(image, colour) {
  const { data, raw: { width, height, channels } } = colour;
  const out = eachPixel(image, (c, u, v) => {
    const o = (Math.floor(v * height) * width + Math.floor(u * width)) * channels;
    const hair = v < 0.3 ? smoothstep(0.3, 0.16, luminance([data[o], data[o + 1], data[o + 2]])) : 0;
    const lips = smoothstep(0, 0.4, near(u, v, 0.5, 0.407, 0.062, 0.027));
    const patch = 0.05 * noise(u * 90, v * 90);
    const own = Math.max(0.42, 0.7 - luminance(c) * 1.1) + patch;
    const rough = ((own + (0.42 - own) * lips) * (1 - hair) + 0.46 * hair) * 255;
    return [255, rough, 0];
  });
  return toWebp(out, 1024, 80);
}

/** The source's relief plus strands of hair, lip lines and brow hairs, which only its colour texture shows. */
export async function headNormal(image, colour) {
  const { width, height } = colour.raw;
  const light = luminances(colour);
  const bumps = relief(colour, 6).map((value, i) => {
    const [u, v] = [((i % width) + 0.5) / width, (Math.floor(i / width) + 0.5) / height];
    if (v > 0.6 || (v > 0.255 && v < 0.3 && Math.abs(Math.abs(u - 0.5) - 0.07) < 0.055)) return 0;
    const hair = smoothstep(0.42, 0.26, light[i]);
    const lips = smoothstep(0, 0.3, near(u, v, 0.5, 0.407, 0.062, 0.027));
    return Math.max(-0.1, Math.min(0.1, value)) * (3 + 7 * hair + 5 * lips);
  });
  return toWebp(emboss(image, bumps), 2048, 80);
}

export const hairColour = (image) => toWebp(eachPixel(image, (c, u, v) => (u < 0.14 && v > 0.78 ? [14, 9, 8] : gradeHair(c))), 1024, 88);

const EYE = { u: 0.196, v: 0.84, size: 0.16 };
export const eyeUv = ([u, v]) => [(u - EYE.u) / EYE.size, (v - EYE.v) / EYE.size];

/** A sharper dark-brown iris painted over the source eye. */
export async function eyeColour(image) {
  const size = 512;
  const { width, height } = image.raw;
  const crop = await sharp(image.data, { raw: image.raw })
    .extract({ left: Math.round(EYE.u * width), top: Math.round(EYE.v * height), width: Math.round(EYE.size * width), height: Math.round(EYE.size * height) })
    .resize(size, size, { kernel: "lanczos3" }).removeAlpha().raw().toBuffer();
  const [cu, cv] = eyeUv([0.2632, 0.932]);
  const radius = 0.0172 / EYE.size;
  const eye = eachPixel({ data: crop, raw: { width: size, height: size, channels: 3 } }, (c, u, v) => {
    const d = Math.hypot(u - cu, v - cv) / radius;
    const angle = Math.atan2(v - cv, u - cu);
    const white = luminance(c) * 255;
    const sclera = mix(c, [white * 0.96, white * 0.9, white * 0.86], 0.75);
    const fibre = 0.5 + 0.5 * Math.sin(angle * 47 + Math.sin(angle * 11) * 2.5) * Math.sin(angle * 23 + 1.3);
    const glow = smoothstep(0.3, 0.75, d) * (0.65 + 0.35 * Math.sin(angle));
    let iris = mix([30, 15, 9], [88, 48, 25], glow * (0.55 + 0.45 * fibre));
    iris = mix(iris, [17, 9, 7], smoothstep(0.78, 1.0, d));
    iris = mix([6, 4, 4], iris, smoothstep(0.36, 0.43, d));
    // The lid's shadow, which keeps the eye from staring.
    const lid = 1 - 0.55 * smoothstep(-0.15, -1.05, (v - cv) / radius) - 0.25 * smoothstep(1.2, 2.2, Math.abs(u - cu) / radius);
    return mix(iris, sclera, smoothstep(0.95, 1.08, d)).map((x) => x * lid);
  });
  return sharp(eye.data, { raw: eye.raw }).webp({ quality: 90 }).toBuffer();
}

// Both arms are mirror images and share one texture, taken from the source's left arm.
const ARM = { u: 0.345, v: 0.54, width: 1280, height: 2048 };
export const isArm = (t, m) => t.every((i) => (m.uv[i][0] < 0.345 || m.uv[i][0] > 0.655) && m.uv[i][1] > 0.26 && m.uv[i][1] < 0.54 && m.p[i][1] > 0.9);
export const armUv = ([u, v]) => [(u < 0.5 ? u : 1 - u) / ARM.u, v / ARM.v];

/** Nails in the source texture, as centre and half size in source pixels. */
const NAILS = [[99.5, 222, 6.5, 7], [56, 266.7, 8, 6], [33.5, 323, 9.5, 8], [65.3, 411.3, 8.5, 7.5], [177.5, 467.8, 9.5, 11]];

/** How far inside a nail a texel lies: 0 at its edge, 1 in the middle, negative outside. Also its place along the nail. */
function nailAt(u, v, size) {
  const [x, y] = [u * ARM.u * size, v * ARM.v * size];
  let best = [-9, 0];
  for (const [cx, cy, rx, ry] of NAILS) {
    const inside = 1 - Math.hypot((x - cx) / rx, (y - cy) / ry);
    if (inside > best[0]) best = [inside, (x - cx) / rx];
  }
  return best;
}

const armBlock = async (source) => {
  const { width, height } = source.raw;
  const data = await sharp(source.data, { raw: source.raw }).removeAlpha()
    .extract({ left: 0, top: 0, width: Math.round(ARM.u * width), height: Math.round(ARM.v * height) })
    .resize(ARM.width, ARM.height, { fit: "fill", kernel: "lanczos3" }).raw().toBuffer();
  return { data, raw: { width: ARM.width, height: ARM.height, channels: 3 } };
};

function mean(image, [u0, v0, u1, v1]) {
  const { width, height, channels } = image.raw;
  const sum = [0, 0, 0];
  let n = 0;
  for (let y = Math.floor(v0 * height); y < v1 * height; y++) for (let x = Math.floor(u0 * width); x < u1 * width; x++, n++) for (let c = 0; c < 3; c++) sum[c] += image.data[(y * width + x) * channels + c];
  return sum.map((s) => s / n);
}

/** Colour, relief and shine for the arms and hands. mesh is the arm mesh with its final texture coordinates. */
export async function armTextures(body, bodyNormal, mesh, wrist) {
  const average = mean(body, [0.08, 0.34, 0.28, 0.46]);
  const block = await armBlock(body);
  const left = { ...mesh, tris: mesh.tris.filter((t) => t.every((i) => mesh.p[i][0] > 0)) };
  const [width, height] = [ARM.width, ARM.height];
  const place = bakePositions(left, width, height);
  const fine = relief(block, 9);
  const size = body.raw.width;
  const index = (u, v) => Math.floor(v * height) * width + Math.floor(u * width);

  const colour = eachPixel(block, (c, u, v) => {
    const i = index(u, v);
    const [x, y, z] = place.subarray(i * 3, i * 3 + 3);
    const hand = v < 0.5;
    let skin = gradeSkin(c, average);
    // Hands in the source are pinker and paler than its arms; bring them half way back.
    if (hand) skin = [skin[0] * 0.985, skin[1] * 0.985, skin[2] * 0.955];
    // Deeper creases on the palm and over the knuckles.
    const crease = Math.max(-0.14, Math.min(0.05, fine[i])) * (hand ? 1.1 : 0.4);
    skin = [skin[0] * (1 + crease * 0.8), skin[1] * (1 + crease * 1.25), skin[2] * (1 + crease * 1.3)];
    skin = mottle(skin, x, y, z);
    if (!Number.isNaN(x)) {
      // Veins, barely there, over the wrist and the back of the hand.
      const near = smoothstep(0.13, 0.03, Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]));
      const vein = smoothstep(0.1, 0.0, Math.abs(noise(x * 34 + 3, y * 34, z * 34))) * near;
      skin = [skin[0] * (1 - 0.05 * vein), skin[1] * (1 - 0.012 * vein), skin[2] * (1 + 0.004 * vein)];
    }
    const [nail, along] = nailAt(u, v, size);
    if (nail > -0.35) {
      const fold = smoothstep(-0.35, -0.02, nail) * smoothstep(0.12, 0.0, nail);
      skin = mix(skin, [skin[0] * 0.86, skin[1] * 0.72, skin[2] * 0.7], fold);
      const polish = mix([226, 152, 146], [240, 190, 178], smoothstep(-0.55, -0.95, along));
      skin = mix(skin, polish.map((p) => p * (0.96 + 0.08 * smoothstep(0, 0.6, nail))), smoothstep(-0.02, 0.1, nail) * 0.9);
    }
    return skin;
  });

  const bumps = fine.map((value, i) => {
    const [u, v] = [((i % width) + 0.5) / width, (Math.floor(i / width) + 0.5) / height];
    const [nail] = nailAt(u, v, size);
    const kept = 1 - smoothstep(-0.4, -0.05, nail);
    return Math.max(-0.16, Math.min(0.1, value)) * (v < 0.5 ? 16 : 7) * kept + 2.2 * smoothstep(-0.08, 0.16, nail);
  });
  const normal = emboss(await armBlock(bodyNormal), blur(bumps, width, height, 1));

  const shine = eachPixel(block, (c, u, v) => {
    const i = index(u, v);
    const [x, y, z] = place.subarray(i * 3, i * 3 + 3);
    const patch = Number.isNaN(x) ? 0 : noise(x * 140, y * 140, z * 140);
    const [nail] = nailAt(u, v, size);
    const rough = 0.56 + 0.05 * patch - Math.max(-0.1, Math.min(0.1, fine[i])) * 0.9;
    return [255, (rough + (0.24 - rough) * smoothstep(0, 0.12, nail)) * 255, 0];
  });
  return { colour: await toWebp(colour, 1280, 84), normal: await toWebp(normal, 1280, 80), roughness: await toWebp(shine, 512, 78) };
}