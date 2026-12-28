import fs from "node:fs";
import path from "node:path";

// Microsoft Rocketbox, MIT licence. The two GLB files are avatar-studio's glTF conversions of the same avatars.
const ROCKETBOX = "https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets";
const STUDIO = "https://raw.githubusercontent.com/memoriesrohit/avatar-studio/main/models";
const HEAD = `${ROCKETBOX}/Avatars/Professions/Business_Female_04/Textures`;
const BODY = `${ROCKETBOX}/Avatars/Adults/Female_Adult_08/Textures`;

export const CLIPS = {
  reference: "f_idle_neutral_01",
  idle: "f_idle_breathe_02",
  listen: "f_gestic_listen_accept_05",
  think: "f_gestic_thoughtful_01",
  talk: "f_gestic_talk_relaxed_02",
};

const FILES = {
  "head.glb": `${STUDIO}/sophia_formal.glb`,
  "body.glb": `${STUDIO}/priya_casual.glb`,
  "head_color.tga": `${HEAD}/f020_head_color.tga`,
  "head_normal.tga": `${HEAD}/f020_head_normal.tga`,
  "head_specular.tga": `${HEAD}/f020_head_specular.tga`,
  "hair_color.tga": `${HEAD}/f020_opacity_color.tga`,
  "body_color.tga": `${BODY}/f008_body_color.tga`,
  "body_normal.tga": `${BODY}/f008_body_normal.tga`,
  ...Object.fromEntries(Object.values(CLIPS).map((clip) => [`${clip}.fbx`, `${ROCKETBOX}/Animations/all_animations_max_motextr_static/${clip}.max.fbx`])),
};

/** Downloads the source files once and returns a path resolver. */
export async function fetchSources(cache) {
  fs.mkdirSync(cache, { recursive: true });
  for (const [name, url] of Object.entries(FILES)) {
    const target = path.join(cache, name);
    if (fs.existsSync(target)) continue;
    console.log("fetching", name);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    fs.writeFileSync(target, Buffer.from(await response.arrayBuffer()));
  }
  return (name) => path.join(cache, name);
}

/** Uncompressed 24/32-bit TGA as raw pixels, top row first. */
export function readTga(file) {
  const b = fs.readFileSync(file);
  if (b[2] !== 2) throw new Error(`${file}: only uncompressed TGA is supported`);
  const [width, height, channels] = [b.readUInt16LE(12), b.readUInt16LE(14), b[16] / 8];
  const topDown = b[17] & 0x20;
  const data = Buffer.alloc(width * height * channels);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const from = 18 + b[0] + ((topDown ? y : height - 1 - y) * width + x) * channels;
    const to = (y * width + x) * channels;
    data[to] = b[from + 2];
    data[to + 1] = b[from + 1];
    data[to + 2] = b[from];
    if (channels === 4) data[to + 3] = b[from + 3];
  }
  return { data, raw: { width, height, channels } };
}
