import * as THREE from "three";

type Shader = { fragmentShader: string };

/** Light bleeds past the terminator, redder as it fades, the way it does through skin. */
function scatter(shader: Shader) {
  const lights = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
    "reflectedLight.directDiffuse += irradiance * diffuseBRDF",
    `const vec3 wrap = vec3( 0.17, 0.09, 0.06 );
    reflectedLight.directDiffuse += saturate( ( dot( geometryNormal, directLight.direction ) + wrap ) / ( 1.0 + wrap ) ) * directLight.color * diffuseBRDF`,
  );
  shader.fragmentShader = shader.fragmentShader.replace("#include <lights_physical_pars_fragment>", lights);
}

interface Grain {
  tile: string;
  /** Repeats of the tile across the texture, in u and v. */
  repeat: [number, number];
  /** Height of the relief in metres. */
  depth: number;
  /** How much the hollows dull the shine. */
  dull: number;
}

/** Pores or threads from a small repeating tile, finer than the main textures can hold. Fades out as they shrink below a pixel. */
function grain(shader: THREE.WebGLProgramParametersWithUniforms, { tile, repeat, depth, dull }: Grain) {
  const map = new THREE.TextureLoader().load(tile);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  Object.assign(shader.uniforms, { grainMap: { value: map }, grainRepeat: { value: new THREE.Vector2(...repeat) } });
  shader.fragmentShader = shader.fragmentShader
    .replace("void main() {", `uniform sampler2D grainMap;
    uniform vec2 grainRepeat;
    void main() {`)
    .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
    vec2 grainUv = vMapUv * grainRepeat;
    float grainHere = texture2D( grainMap, grainUv ).r;
    roughnessFactor = clamp( roughnessFactor + ( 0.5 - grainHere ) * ${dull.toFixed(3)}, 0.05, 1.0 );`)
    .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
    {
      vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition );
      vec3 r1 = cross( sy, normal ), r2 = cross( normal, sx );
      float area = dot( sx, r1 );
      vec2 rise = vec2( texture2D( grainMap, grainUv + dFdx( grainUv ) ).r, texture2D( grainMap, grainUv + dFdy( grainUv ) ).r ) - grainHere;
      vec3 slope = sign( area ) * ( rise.x * r1 + rise.y * r2 ) * ${depth.toFixed(6)};
      normal = normalize( abs( area ) * normal - slope );
    }`);
}

function physical(source: THREE.MeshStandardMaterial) {
  const material = new THREE.MeshPhysicalMaterial();
  const { defines } = material;
  THREE.MeshStandardMaterial.prototype.copy.call(material, source);
  material.defines = defines;
  return material;
}

const skin = (repeat: [number, number]) => (source: THREE.MeshStandardMaterial) => {
  const material = physical(source);
  material.envMapIntensity = 0.9;
  material.specularIntensity = 0.75;
  material.onBeforeCompile = (shader) => {
    scatter(shader);
    grain(shader, { tile: "/avatar/skin.webp", repeat, depth: 0.00011, dull: 0.16 });
  };
  material.customProgramCacheKey = () => "skin";
  return material;
};

function cotton(source: THREE.MeshStandardMaterial) {
  const material = physical(source);
  material.normalScale.setScalar(1.15);
  material.sheen = 0.4;
  material.sheenRoughness = 0.55;
  material.sheenColor.set("#a9d3df");
  material.onBeforeCompile = (shader) => grain(shader, { tile: "/avatar/weave.webp", repeat: [2, 2], depth: 0.00016, dull: 0.12 });
  material.customProgramCacheKey = () => "cotton";
  return material;
}
function eyes(source: THREE.MeshStandardMaterial) {
  source.envMapIntensity = 1.3;
  return source;
}

/** Solid strands write depth first; the soft fringe blends over them, so hair never sorts wrongly. */
function layerHair(mesh: THREE.SkinnedMesh) {
  const fringe = mesh.material as THREE.MeshStandardMaterial;
  fringe.depthWrite = false;
  fringe.alphaTest = 0.02;
  fringe.envMapIntensity = 0.6;
  const core = mesh.clone();
  core.material = fringe.clone();
  Object.assign(core.material, { transparent: false, depthWrite: true, alphaTest: 0.55 });
  core.morphTargetInfluences = mesh.morphTargetInfluences;
  core.castShadow = true;
  mesh.parent?.add(core);
}

const UPGRADES: Record<string, (source: THREE.MeshStandardMaterial) => THREE.Material> = {
  Skin: skin([18, 18]),
  Arms: skin([16, 25]),
  Kurta: cotton,
  Eyes: eyes,
};

export function dressModel(scene: THREE.Object3D) {
  const meshes: THREE.SkinnedMesh[] = [];
  scene.traverse((node) => {
    if (node instanceof THREE.SkinnedMesh) meshes.push(node);
  });
  const upgraded = new Map<string, THREE.Material>();
  for (const mesh of meshes) {
    const source = mesh.material as THREE.MeshStandardMaterial;
    if (source.map) source.map.anisotropy = 8;
    const material = upgraded.get(source.name) ?? UPGRADES[source.name]?.(source) ?? source;
    upgraded.set(source.name, material);
    mesh.material = material;
    // Skinned bounds follow the bind pose, so culling would drop raised arms.
    mesh.frustumCulled = false;
    mesh.castShadow = source.name !== "Hair" && source.name !== "Eyes";
    mesh.receiveShadow = source.name !== "Eyes";
    if (source.name === "Hair") layerHair(mesh);
  }
  return meshes;
}
