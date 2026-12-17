
"use client";

import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import { Float } from "@react-three/drei";
import { useRef } from "react";
import * as THREE from "three";

function Earth() {
  const earthRef = useRef<THREE.Mesh>(null);
  const ringsRef = useRef<THREE.Group>(null);

  const texture = useLoader(
    THREE.TextureLoader,
    "/earth-texture.jpg"
  );

  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  useFrame((state, delta) => {
    if (earthRef.current) {
      earthRef.current.rotation.y += delta * 0.13;
    }

    if (ringsRef.current) {
      ringsRef.current.rotation.y += delta * 0.08;
    }
  });

  return (
    <Float speed={1} rotationIntensity={0.05} floatIntensity={0.15}>
      <group>
        {/* Real Earth surface */}
        <mesh ref={earthRef}>
          <sphereGeometry args={[1.2, 96, 96]} />
          <meshStandardMaterial
  map={texture}
  color="#8abfff"
  roughness={0.65}
  metalness={0.15}
/>
        </mesh>

        {/* Orange atmosphere */}
        <mesh scale={1.055}>
          <sphereGeometry args={[1.2, 64, 64]} />
          <meshBasicMaterial
            color="#ff741f"
            transparent
            opacity={0.13}
            side={THREE.BackSide}
          />
        </mesh>

        {/* Orange orbital rings */}
        <group ref={ringsRef}>
          <mesh rotation={[Math.PI / 2.5, 0.2, 0]}>
            <torusGeometry args={[1.58, 0.009, 12, 160]} />
            <meshBasicMaterial color="#ff741f" />
          </mesh>

          <mesh rotation={[0.8, 0.4, 0.7]}>
            <torusGeometry args={[1.72, 0.006, 12, 160]} />
            <meshBasicMaterial
              color="#ffad65"
              transparent
              opacity={0.7}
            />
          </mesh>
        </group>
      </group>
    </Float>
  );
}

export default function AIOrb() {
  return (
    <div className="h-[320px] w-full">
      <Canvas
        camera={{ position: [0, 0, 5], fov: 45 }}
        dpr={[1, 1.5]}
        gl={{ antialias: true, alpha: true }}
      >
        <ambientLight intensity={1.2} />

        <directionalLight
          position={[3, 4, 5]}
          intensity={2.5}
        />

        <pointLight
          position={[-3, -2, 2]}
          color="#ff741f"
          intensity={2}
        />

        <Earth />
      </Canvas>
    </div>
  );
}
