"use client";

import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import { Component, type ReactNode, Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { useOnScreen } from "@/hooks/useOnScreen";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import type { AvatarProps } from "@/lib/types";
import Lighting from "./Lighting";
import { createMeera } from "./meera";

const MODEL = "/avatar/meera.glb";

interface MeeraAvatarProps extends AvatarProps {
  /** Called once she is on screen. */
  onReady?: () => void;
  /** Shown if the browser cannot draw her. */
  fallback?: ReactNode;
}

function Meera({ mood, getMouth, onReady }: Omit<MeeraAvatarProps, "fallback">) {
  const calm = useReducedMotion();
  const gltf = useLoader(GLTFLoader, MODEL, (loader) => loader.setMeshoptDecoder(MeshoptDecoder));
  const meera = useMemo(() => createMeera(gltf, calm), [gltf, calm]);

  useEffect(() => onReady?.(), [onReady]);
  useFrame(({ camera }, delta) => meera.update(mood, getMouth(), camera, delta));

  return <primitive object={meera.scene} />;
}

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export default function MeeraAvatar({ fallback = null, ...meera }: MeeraAvatarProps) {
  const box = useRef<HTMLDivElement>(null);
  const onScreen = useOnScreen(box);

  return (
    <div ref={box} className="h-full w-full" role="img" aria-label="Meera, the shop owner, in a teal block-print kurta">
      <Boundary fallback={fallback}>
        <Canvas
          shadows={{ type: THREE.PCFShadowMap }}
          dpr={[1, 1.75]}
          frameloop={onScreen ? "always" : "never"}
          gl={{ alpha: true, antialias: true, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.02 }}
          camera={{ near: 0.5, far: 12 }}
        >
          <Lighting />
          <Suspense fallback={null}>
            <Meera {...meera} />
          </Suspense>
        </Canvas>
      </Boundary>
    </div>
  );
}
