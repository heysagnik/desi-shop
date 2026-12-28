import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const FOV = 20;
const TOP = 1.83;
const MIN_HEIGHT = 0.9;
const MAX_HEIGHT = 0.96;
const MIN_WIDTH = 0.94;

/** Frames her from the crown to the waist, stepping back a little in narrow panels so her hands stay in view. */
function Framing() {
  const get = useThree((state) => state.get);
  const { width, height } = useThree((state) => state.size);

  useEffect(() => {
    const camera = get().camera as THREE.PerspectiveCamera;
    const aspect = width / height;
    const visible = THREE.MathUtils.clamp(MIN_WIDTH / aspect, MIN_HEIGHT, MAX_HEIGHT);
    const distance = visible / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    camera.fov = FOV;
    camera.aspect = aspect;
    camera.position.set(0, TOP - visible / 2 + 0.05, distance);
    camera.lookAt(0, TOP - visible / 2, 0);
    camera.updateProjectionMatrix();
  }, [get, width, height]);

  return null;
}

function Studio() {
  const get = useThree((state) => state.get);

  useEffect(() => {
    const { gl, scene } = get();
    const generator = new THREE.PMREMGenerator(gl);
    const room = generator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = room.texture;
    scene.environmentIntensity = 0.34;
    generator.dispose();
    return () => room.dispose();
  }, [get]);

  return null;
}

const SLOW_FRAME_S = 1 / 34;
const SAMPLE = 50;

/** Drops the resolution once if the device cannot keep up. */
function Quality() {
  const setDpr = useThree((state) => state.setDpr);
  const frames = useRef({ count: 0, time: 0, settled: false });

  useFrame((_, delta) => {
    const seen = frames.current;
    if (seen.settled || delta > 0.25) return;
    seen.count++;
    seen.time += delta;
    if (seen.count < SAMPLE) return;
    if (seen.time / seen.count > SLOW_FRAME_S) {
      setDpr(1);
      seen.settled = true;
    }
    seen.count = seen.time = 0;
  });

  return null;
}

const CHEST: [number, number, number] = [0, 1.35, 0];

export default function Lighting() {
  const [target] = useState(() => new THREE.Object3D());

  return (
    <>
      <Framing />
      <Studio />
      <Quality />
      <hemisphereLight args={["#fffaf5", "#d8bfae", 0.62]} />
      <primitive object={target} position={CHEST} />
      <directionalLight
        position={[-1.3, 3.1, 2.1]}
        target={target}
        color="#fff6ec"
        intensity={2.45}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-radius={5}
        shadow-bias={-0.0004}
        shadow-normalBias={0.006}
      >
        <orthographicCamera attach="shadow-camera" args={[-0.75, 0.75, 0.75, -0.95, 0.8, 5]} />
      </directionalLight>
      <directionalLight position={[2.2, 2.1, -1.2]} color="#ffe8d2" intensity={0.95} />
      <directionalLight position={[-2.4, 2, -1.6]} color="#fff1e4" intensity={0.75} />
    </>
  );
}
