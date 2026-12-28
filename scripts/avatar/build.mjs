// Builds public/avatar/meera.glb from Microsoft Rocketbox parts (MIT). Run with `npm run build:avatar`,
// which also draws the shop behind her (shop.mjs).
import path from "node:path";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from "@gltf-transform/extensions";
import { dedup, prune, quantize, reorder, resample, sparse } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import * as THREE from "three";
import { createLimb, helpersOf } from "../../components/avatar/limbs.ts";
import { fingerLines, handDirections, sculptArms, spreadBends } from "./arms.mjs";
import { writeTiles } from "./detail.mjs";
import { bead, between, torus } from "./jewellery.mjs";
import { bakeKurtaNormal, buildKurta, buildPiping, buildPlacket, chestAt, layPrint, PLACKET, printTile } from "./kurta.mjs";
import { add, dot, join, pick, readMesh, relax, smoothNormals, smoothstep, sub, subdivide, surface, unit } from "./mesh.mjs";
import { calibrate, keepInView, makeRig, measureHands, solveArm, transfer } from "./motion.mjs";
import { pressPalm } from "./palms.mjs";
import { ARM_POSES } from "./poses.mjs";
import { armTextures, armUv, eyeColour, eyeUv, hairColour, headColour, headNormal, headRoughness, isArm } from "./skin.mjs";
import { CLIPS, fetchSources, readTga } from "./sources.mjs";

const OUT = "public/avatar/meera.glb";
const SIDES = ["Left", "Right"];
const PAIRED = ["eyeBlink", "eyeSquint", "eyeWide", "browDown", "cheekSquint", "mouthSmile", "mouthStretch", "mouthLowerDown", "mouthUpperUp", "mouthPress", "mouthDimple", "eyeLookDown", "eyeLookUp"];
const SINGLE = ["browInnerUp", "browOuterUpLeft", "browOuterUpRight", "jawOpen", "mouthClose", "mouthFunnel", "mouthPucker", "mouthRollLower", "mouthRollUpper", "mouthShrugUpper"];
const SHAPES = [...SINGLE, ...PAIRED.flatMap((name) => SIDES.map((side) => name + side))];

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
await MeshoptEncoder.ready;
const file = await fetchSources(process.env.AVATAR_CACHE ?? path.resolve("node_modules/.cache/avatar"));
const [headDoc, bodyDoc] = [await io.read(file("head.glb")), await io.read(file("body.glb"))];

const plain = (name) => name.replace("mixamorig:", "");
const BONES = /^(Hips|Spine[12]?|Neck|Head|(Left|Right)(Eye|Shoulder|Arm|ForeArm|Hand.*))$/;
const FALLBACK = (name) => (BONES.test(name) ? name : /Leg|Foot|Toe/.test(name) ? "Hips" : "Head");
const tidy = (mesh) => {
  mesh.skin = mesh.skin.map((weights) => {
    const out = new Map();
    for (const [joint, w] of weights) out.set(FALLBACK(plain(joint)), (out.get(FALLBACK(plain(joint))) ?? 0) + w);
    return out;
  });
  return mesh;
};
const pairUp = (mesh) => {
  for (const name of PAIRED) {
    const [l, r] = SIDES.map((side) => mesh.morphs[name + side]);
    if (!l) continue;
    mesh.morphs[name] = l.map((v, i) => add(v, r[i]));
    for (const side of SIDES) delete mesh.morphs[name + side];
  }
  return mesh;
};

// Skeleton
const nodes = headDoc.getRoot().listNodes().filter((n) => BONES.test(plain(n.getName())));
const parentOf = new Map(nodes.flatMap((n) => n.listChildren().map((c) => [plain(c.getName()), plain(n.getName())])));
const bones = nodes.map((n) => ({ name: plain(n.getName()), parent: parentOf.get(plain(n.getName())), translation: n.getTranslation(), rotation: n.getRotation() }));
const depth = (b) => (b?.parent ? 1 + depth(bones.find((x) => x.name === b.parent)) : 0);
for (const [name, parent, like] of SIDES.flatMap(helpersOf)) bones.push({ ...bones.find((b) => b.name === like), name, parent });
bones.sort((a, b) => depth(a) - depth(b));
const rig = makeRig(bones);
rig.get("Hips").updateMatrixWorld(true);
measureHands(rig);
rig.limbs = SIDES.map((side) => createLimb((name) => rig.get(name), side));
const restPose = new Map([...rig].map(([name, node]) => [name, node.quaternion.clone()]));
const at = (name) => rig.get(name).getWorldPosition(new THREE.Vector3()).toArray();
const inverseBinds = bones.map((b) => rig.get(b.name).matrixWorld.clone().invert().toArray());
const armBones = Object.fromEntries(SIDES.map((side) => [side.toLowerCase(), { shoulder: at(`${side}Arm`), elbow: at(`${side}ForeArm`), wrist: at(`${side}Hand`) }]));

// Meshes
const isEye = (t, m) => t.every((i) => m.uv[i][0] > 0.2 && m.uv[i][0] < 0.352 && m.uv[i][1] > 0.842);
const face = pairUp(tidy(readMesh(headDoc, "Body", SHAPES)));
const head = subdivide(pick(face, (t, m) => !isEye(t, m)));
relax(head, 6, (p) => smoothstep(1.672, 1.69, p[1]), { weights: false });
const eyes = subdivide(pick(face, isEye));
eyes.uv = eyes.uv.map(eyeUv);
eyes.morphs = {};
const hair = subdivide(pairUp(tidy(readMesh(headDoc, "Hair", SHAPES))));
const clothes = tidy(readMesh(bodyDoc, "Outfit_original"));
const isWatch = (t, m) => t.some((i) => m.uv[i][1] > 0.6);
const underSleeve = (t, m) => t.every((i) => {
  const { shoulder, elbow } = armBones[m.p[i][0] > 0 ? "left" : "right"];
  return dot(sub(m.p[i], shoulder), unit(sub(elbow, shoulder))) < 0.115;
});
const arms = subdivide(pick(tidy(readMesh(bodyDoc, "Skin_tee")), (t, m) => !isWatch(t, m) && !underSleeve(t, m)));
arms.uv = arms.uv.map(armUv);
// Spread the wrist's bend and twist over a few centimetres.
relax(arms, 10, (p) => {
  const { elbow, wrist } = armBones[p[0] > 0 ? "left" : "right"];
  const along = dot(sub(p, wrist), unit(sub(wrist, elbow)));
  return smoothstep(-0.07, -0.02, along) * smoothstep(0.045, 0.01, along);
});
sculptArms(arms, armBones, handDirections(at), fingerLines(at));
spreadBends(arms, armBones);
const cloth = buildKurta(clothes, face, pick(clothes, isArm), armBones);
const onKurta = surface(cloth);
const kurta = spreadBends(layPrint(cloth, armBones), armBones);
const placket = join(buildPlacket(onKurta), spreadBends(buildPiping(cloth), armBones));
const buttons = join(...[0.02, 0.068, 0.116, 0.164, 0.212].map((drop) => {
  const y = PLACKET.top - drop;
  const hit = chestAt(onKurta, 0, y);
  const button = bead(add(hit.at, hit.normal, 0.0026), hit.normal, 0.0056, 0.0022, "Spine2");
  button.skin = button.skin.map(() => hit.skin);
  return button;
}));
const wrist = armBones.left;
const ringFinger = [at("LeftHandRing1"), at("LeftHandRing2")];
const gold = join(
  torus(between(wrist.elbow, wrist.wrist, 0.198), unit(add(unit(sub(wrist.wrist, wrist.elbow)), [0.12, 0.1, 0])), 0.0295, 0.0021, "LeftRoll3", 56, 10),
  torus(between(...ringFinger, 0.017), unit(sub(ringFinger[1], ringFinger[0])), 0.0098, 0.0013, "LeftHandRing1", 28, 8),
  ...[-1, 1].map((side) => bead([side * 0.0702, 1.5731, -0.0388], [side, 0, 0.35].map((v) => v / 1.06), 0.0034, 0.0026, "Head")),
);

// Motion
const animation = headDoc.getRoot().listAnimations().find((a) => a.getName() === "Idle");
const reference = (time) => new Map(animation.listChannels().filter((c) => c.getTargetPath() === "rotation" && rig.has(plain(c.getTargetNode().getName()))).map((c) => {
  const times = c.getSampler().getInput().getArray();
  const values = c.getSampler().getOutput();
  let k = times.findIndex((t) => t >= time);
  if (k < 0) k = times.length - 1;
  const b = new THREE.Quaternion().fromArray(values.getElement(k, []));
  if (k === 0) return [plain(c.getTargetNode().getName()), b];
  const a = new THREE.Quaternion().fromArray(values.getElement(k - 1, []));
  return [plain(c.getTargetNode().getName()), a.slerp(b, (time - times[k - 1]) / (times[k] - times[k - 1]))];
}));
const fit = calibrate(rig, file(`${CLIPS.reference}.fbx`), reference);
console.log("skeleton match error", fit.error.toFixed(4), "rad");
const clip = (name, options) => transfer(rig, file(`${CLIPS[name]}.fbx`), fit, options);
const idle = clip("idle");
const settled = (calm, options) => ({ ...options, calm, around: idle.tracks });
const clips = { idle, listen: clip("listen", settled(0.3)), think: clip("think", settled(0.35)), talk: clip("talk", settled(0.5, { to: 22 })) };

// A straight torso for the namaste, so the pressed hands sit over the breastbone.
clips.upright = { times: [0], tracks: new Map(["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head"].map((bone) => [bone, [restPose.get(bone).toArray()]])) };

const bindOf = new Map(bones.map((b, i) => [b.name, new THREE.Matrix4().fromArray(inverseBinds[i])]));
for (const [name, pose] of Object.entries(ARM_POSES)) {
  // The torso faces straight ahead while posing, so that both arms come out as mirror images.
  restPose.forEach((q, bone) => rig.get(bone).quaternion.copy(q));
  rig.get("Hips").updateMatrixWorld(true);
  for (const side of SIDES) {
    if (!pose[side].pressed) {
      solveArm(rig, side, pose[side]);
      continue;
    }
    const reset = () => {
      restPose.forEach((q, bone) => bone.startsWith(side) && rig.get(bone).quaternion.copy(q));
      rig.get("Hips").updateMatrixWorld(true);
    };
    const skin = pressPalm(rig, side, pose[side], arms, bindOf, reset);
    const depths = skin.map((p) => p.x * (side === "Left" ? -1 : 1));
    console.log("namaste", side, `deepest ${(Math.max(...depths) * 1000).toFixed(1)} mm, ${depths.filter((d) => d > -0.002).length} vertices in contact`);
  }
  const moved = [...rig.keys()].filter((bone) => /Shoulder|Arm|Hand/.test(bone));
  clips[name] = { times: [0], tracks: new Map(moved.map((bone) => [bone, [rig.get(bone).quaternion.toArray()]])) };
}

clips.talk = keepInView(rig, clips.talk, clips.rest.tracks);
delete clips.rest;
// She idles and listens with her arms crossed, so only the torso of those captures is used.
for (const name of ["idle", "listen"]) for (const bone of clips[name].tracks.keys()) if (/^(Left|Right)/.test(bone)) clips[name].tracks.delete(bone);

// Output
const doc = new Document();
doc.createExtension(EXTTextureWebP).setRequired(true);
const buffer = doc.createBuffer();
const scene = doc.createScene();
const joints = new Map(bones.map((b) => [b.name, doc.createNode(b.name).setTranslation(b.translation).setRotation(b.rotation)]));
for (const b of bones) (b.parent ? joints.get(b.parent) : scene).addChild(joints.get(b.name));
const accessor = (type, array, normalized = false) => doc.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buffer);
const skin = doc.createSkin().setSkeleton(joints.get("Hips")).setInverseBindMatrices(accessor("MAT4", new Float32Array(inverseBinds.flat())));
for (const b of bones) skin.addJoint(joints.get(b.name));
const jointIndex = new Map(bones.map((b, i) => [b.name, i]));
const texture = (name, image) => doc.createTexture(name).setImage(image).setMimeType("image/webp");

function addMesh(name, mesh, material) {
  const top = mesh.skin.map((weights) => {
    const best = [...weights].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = best.reduce((s, [, w]) => s + w, 0);
    const bytes = best.map(([, w]) => Math.round((w / total) * 255));
    bytes[0] += 255 - bytes.reduce((s, w) => s + w, 0);
    return [0, 1, 2, 3].map((k) => [best[k] ? jointIndex.get(best[k][0]) : 0, bytes[k] ?? 0]);
  });
  const prim = doc.createPrimitive().setMaterial(material)
    .setIndices(accessor("SCALAR", new (mesh.p.length > 65535 ? Uint32Array : Uint16Array)(mesh.tris.flat())))
    .setAttribute("POSITION", accessor("VEC3", new Float32Array(mesh.p.flat())))
    .setAttribute("NORMAL", accessor("VEC3", new Float32Array(mesh.n.flat())))
    .setAttribute("TEXCOORD_0", accessor("VEC2", new Float32Array(mesh.uv.flat())))
    .setAttribute("JOINTS_0", accessor("VEC4", new Uint8Array(top.flatMap((t) => t.map(([j]) => j)))))
    .setAttribute("WEIGHTS_0", accessor("VEC4", new Uint8Array(top.flatMap((t) => t.map(([, w]) => w))), true));
  if (mesh.uv2) prim.setAttribute("TEXCOORD_1", accessor("VEC2", new Float32Array(mesh.uv2.flat())));
  const names = Object.keys(mesh.morphs);
  for (const k of names) prim.addTarget(doc.createPrimitiveTarget(k).setAttribute("POSITION", accessor("VEC3", new Float32Array(mesh.morphs[k].flat().map((v) => (Math.abs(v) < 2e-5 ? 0 : v))))));
  const made = doc.createMesh(name).addPrimitive(prim).setExtras({ targetNames: names }).setWeights(names.map(() => 0));
  scene.addChild(doc.createNode(name).setMesh(made).setSkin(skin));
  console.log(name.padEnd(8), `${mesh.p.length} vertices, ${mesh.tris.length} triangles, ${names.length} shapes`);
}

const tga = (name) => readTga(file(`${name}.tga`));
const [headTga, bodyTga, bodyNormalTga] = [tga("head_color"), tga("body_color"), tga("body_normal")];
const material = (name, colour, extra = {}) => {
  const m = doc.createMaterial(name).setMetallicFactor(0).setRoughnessFactor(extra.roughness ?? 1);
  if (colour) m.setBaseColorTexture(texture(`${name}Colour`, colour));
  if (extra.normal) m.setNormalTexture(texture(`${name}Normal`, extra.normal));
  return m;
};
addMesh("Head", head, material("Skin", await headColour(headTga, face), { normal: await headNormal(tga("head_normal"), headTga) })
  .setMetallicRoughnessTexture(texture("SkinRoughness", await headRoughness(tga("head_specular"), headTga))));
addMesh("Eyes", eyes, material("Eyes", await eyeColour(headTga), { roughness: 0.08 }));
addMesh("Hair", hair, material("Hair", await hairColour(tga("hair_color")), { roughness: 0.48 }).setAlphaMode("BLEND").setDoubleSided(true));
const armSkin = await armTextures(bodyTga, bodyNormalTga, arms, armBones.left.wrist);
addMesh("Arms", arms, material("Arms", armSkin.colour, { normal: armSkin.normal }).setMetallicRoughnessTexture(texture("ArmsRoughness", armSkin.roughness)));
const cotton = material("Kurta", await printTile(), { normal: await bakeKurtaNormal(bodyNormalTga, kurta, armBones), roughness: 0.9 }).setDoubleSided(true);
cotton.getNormalTextureInfo().setTexCoord(1);
addMesh("Kurta", kurta, cotton);
addMesh("Placket", placket, cotton);
addMesh("Buttons", buttons, material("Wood", null, { roughness: 0.4 }).setBaseColorFactor([0.09, 0.035, 0.02, 1]));
addMesh("Gold", smoothNormals(gold), material("Gold", null, { roughness: 0.24 }).setBaseColorFactor([0.83, 0.52, 0.17, 1]).setMetallicFactor(1));

for (const [name, { times, tracks }] of Object.entries(clips)) {
  const input = accessor("SCALAR", new Float32Array(times));
  const animation = doc.createAnimation(name);
  for (const [bone, values] of tracks) {
    const output = accessor("VEC4", new Int16Array(values.flat().map((v) => Math.round(v * 32767))), true);
    const sampler = doc.createAnimationSampler().setInput(input).setOutput(output);
    animation.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(joints.get(bone)).setTargetPath("rotation").setSampler(sampler));
  }
}

doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await doc.transform(resample({ tolerance: 0.0015 }), dedup(), prune({ keepAttributes: true, keepLeaves: true }), quantize({ pattern: /^(NORMAL|TEXCOORD_1)$/, patternTargets: /^$/ }), reorder({ encoder: MeshoptEncoder }), sparse());
await io.write(OUT, doc);
await writeTiles(path.dirname(OUT));
const { size } = await import("node:fs").then((fs) => fs.statSync(OUT));
console.log(OUT, `${(size / 1e6).toFixed(2)} MB`);
