// Draws the softly blurred cloth shop behind Meera, by projecting simple shelves and fabric stacks.
import sharp from "sharp";

const OUT = "public/avatar/shop.webp";
const [WIDTH, HEIGHT] = [1600, 1100];
const EYE = 1.5;
const FOCAL = 1050;
const HORIZON = 0.44;

const FABRICS = ["#7d1d2d", "#a63a46", "#c98a7d", "#d9b27c", "#c79a4b", "#efe2cb", "#e6d2b4", "#2f6f80", "#7fa6a5", "#b56a43", "#d8c3a5", "#8f4a5b", "#f3eadb", "#5f7a63"];

let seed = 11;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const between = (a, b) => a + (b - a) * random();
const choose = (list) => list[Math.floor(random() * list.length)];

const project = ([x, y, z]) => [WIDTH / 2 + (x / z) * FOCAL, HEIGHT * HORIZON - ((y - EYE) / z) * FOCAL];
const shade = (hex, k) => `rgb(${[1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).join()})`;
const faces = [];
const quad = (points, fill) => faces.push({ z: Math.max(...points.map((p) => p[2])), svg: `<polygon points="${points.map((p) => project(p).map((v) => v.toFixed(1)).join()).join(" ")}" fill="${fill}"/>` });

/** The three sides of a box that the camera can see. */
function box([x0, x1], [y0, y1], [z0, z1], colour) {
  const side = x0 > 0 ? x0 : x1;
  const lid = y1 < EYE ? y1 : y0;
  quad([[side, y0, z0], [side, y0, z1], [side, y1, z1], [side, y1, z0]], shade(colour, 0.8));
  quad([[x0, lid, z0], [x1, lid, z0], [x1, lid, z1], [x0, lid, z1]], shade(colour, y1 < EYE ? 1.08 : 0.62));
  quad([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], shade(colour, 0.95));
}

function stack(xs, base, zs, room) {
  let y = base;
  const layers = 3 + Math.floor(random() * 5);
  for (let i = 0; i < layers && y < base + room - 0.07; i++) {
    const thickness = between(0.035, 0.065);
    const inset = between(0, 0.025);
    box([xs[0] + inset, xs[1] - inset], [y, y + thickness - 0.005], [zs[0] + inset, zs[1]], choose(FABRICS));
    y += thickness;
  }
}

const LEVELS = [0.35, 0.78, 1.21, 1.64, 2.07];
const WOOD = "#c9a77e";

function sideWall(side) {
  const xs = (a, b) => (side < 0 ? [-b, -a] : [a, b]);
  for (let z = 7; z >= 2.6; z -= 1.1) {
    box(xs(1.75, 2.25), [0, 2.55], [z + 1.02, z + 1.08], WOOD);
    for (const y of LEVELS) {
      box(xs(1.75, 2.25), [y - 0.035, y], [z, z + 1.05], WOOD);
      for (let k = 2; k >= 0; k--) stack(xs(1.8, 2.2), y, [z + 0.04 + k * 0.34, z + 0.34 + k * 0.34], 0.38);
    }
  }
  quad([[side * 2.26, 0, 2], [side * 2.26, 0, 9], [side * 2.26, 3, 9], [side * 2.26, 3, 2]], "#d8c0a0");
}

function backWall() {
  quad([[-2.4, 0, 9], [2.4, 0, 9], [2.4, 3, 9], [-2.4, 3, 9]], "#ead9c0");
  for (const y of LEVELS) {
    box([-1.6, 1.6], [y - 0.04, y], [8.3, 8.8], WOOD);
    for (let x = -1.55; x < 1.5; x += 0.45) stack([x, x + 0.38], y, [8.35, 8.7], 0.36);
  }
}

quad([[-2.4, 0, 1.6], [2.4, 0, 1.6], [2.4, 0, 9.1], [-2.4, 0, 9.1]], "#cdb08b");
quad([[-2.4, 3, 1.6], [2.4, 3, 1.6], [2.4, 3, 9.1], [-2.4, 3, 9.1]], "#f3e7d3");
backWall();
sideWall(-1);
sideWall(1);
faces.sort((a, b) => b.z - a.z);

const lamps = [3.4, 5, 6.8].flatMap((z) => [-0.75, 0.75].map((x) => ({ at: project([x, 2.98, z]), r: 150 / z })));
const glow = lamps.map(({ at: [x, y], r }) => `<ellipse cx="${x}" cy="${y}" rx="${r * 1.5}" ry="${r * 0.55}" fill="#fffaf0"/>`).join("");
const svg = (body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">${body}</svg>`);

const scene = await sharp(svg(faces.map((f) => f.svg).join(""))).blur(9).png().toBuffer();
const lights = await sharp(svg(glow)).blur(12).png().toBuffer();
const haze = svg(`<defs><radialGradient id="h" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="#fff3df" stop-opacity=".62"/><stop offset=".55" stop-color="#f6e6cc" stop-opacity=".3"/><stop offset="1" stop-color="#4a2418" stop-opacity=".3"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#h)"/>`);
const { size } = await sharp(scene).composite([{ input: lights, blend: "screen" }, { input: haze }]).webp({ quality: 72 }).toFile(OUT);
console.log(OUT, `${Math.round(size / 1024)} kB`);
