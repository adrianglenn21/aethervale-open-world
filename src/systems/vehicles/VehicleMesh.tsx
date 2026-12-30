import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { VehicleSpec } from '../../types/game';
import { LIVE } from '../../stores/gameStore';
import { plankTexture } from '../../utils/textures';

interface Props {
  spec: Pick<VehicleSpec, 'color' | 'kind'>;
  wheelsRef?: React.MutableRefObject<THREE.Group[]>;
  moving?: boolean;
}

/** Stylized procedural low-poly vehicle: rounded body panels, glazed cabin,
 *  spinning spoked wheels (cart) / rolling tyres (cars), lights that glow at night. */
export default function VehicleMesh({ spec, wheelsRef, moving }: Props) {
  const headlightMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#fff3cf', emissive: new THREE.Color('#ffdf9e'), emissiveIntensity: 0.15, roughness: 0.3,
  }), []);
  const mats = useMemo(() => ({
    body: new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.38, metalness: 0.55 }),
    bodyDark: new THREE.MeshStandardMaterial({ color: new THREE.Color(spec.color).offsetHSL(0, 0, -0.13), roughness: 0.5, metalness: 0.4 }),
    glass: new THREE.MeshStandardMaterial({ color: '#27404d', roughness: 0.15, metalness: 0.6 }),
    tyre: new THREE.MeshStandardMaterial({ color: '#22211f', roughness: 0.95 }),
    hub: new THREE.MeshStandardMaterial({ color: '#b9bec4', roughness: 0.35, metalness: 0.7 }),
    chrome: new THREE.MeshStandardMaterial({ color: '#c8ccd2', roughness: 0.25, metalness: 0.8 }),
    tail: new THREE.MeshStandardMaterial({ color: '#a12622', emissive: new THREE.Color('#ff3526'), emissiveIntensity: 0.15, roughness: 0.4 }),
    wood: new THREE.MeshStandardMaterial({ map: plankTexture('#8a6844'), color: '#97744c', roughness: 0.95 }),
    hay: new THREE.MeshStandardMaterial({ color: '#d9b45e', roughness: 1 }),
    crate: new THREE.MeshStandardMaterial({ map: plankTexture('#a07a4e'), color: '#a9835a', roughness: 0.95 }),
  }), [spec.color]);

  const reg = (i: number) => (g: THREE.Group | null) => {
    if (wheelsRef && g) wheelsRef.current[i] = g;
  };

  useFrame(() => {
    const night = 1 - LIVE.dayFactor;
    headlightMat.emissiveIntensity = 0.12 + night * (moving ? 2.4 : 0.7);
    mats.tail.emissiveIntensity = 0.12 + night * (moving ? 1.8 : 0.4);
  });

  const carWheel = (key: number, x: number, z: number) => (
    <group key={key} ref={reg(key)} position={[x, 0.34, z]}>
      <mesh material={mats.tyre} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.34, 0.34, 0.24, 18]} />
      </mesh>
      <mesh material={mats.hub} rotation={[0, 0, Math.PI / 2]} position={[0, 0, 0]}>
        <cylinderGeometry args={[0.16, 0.16, 0.26, 12]} />
      </mesh>
    </group>
  );

  if (spec.kind === 'cart') {
    return (
      <group>
        {/* bed + rails */}
        <mesh material={mats.wood} position={[0, 0.78, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.7, 0.12, 2.7]} />
        </mesh>
        {[-0.8, 0.8].map((x, i) => (
          <mesh key={i} material={mats.wood} position={[x, 1.05, 0]} castShadow>
            <boxGeometry args={[0.08, 0.5, 2.7]} />
          </mesh>
        ))}
        <mesh material={mats.wood} position={[0, 1.05, -1.3]}>
          <boxGeometry args={[1.7, 0.5, 0.08]} />
        </mesh>
        {/* cargo: hay bales + crate */}
        <mesh material={mats.hay} position={[-0.4, 1.12, -0.7]} rotation={[0, 0.3, 0]} castShadow>
          <sphereGeometry args={[0.48, 12, 10]} />
        </mesh>
        <mesh material={mats.hay} position={[0.42, 1.1, -0.72]} rotation={[0, -0.2, 0]} castShadow>
          <sphereGeometry args={[0.44, 12, 10]} />
        </mesh>
        <mesh material={mats.crate} position={[0, 1.15, 0.75]} rotation={[0, 0.15, 0]} castShadow>
          <boxGeometry args={[1.05, 0.62, 0.95]} />
        </mesh>
        {/* shafts */}
        {[-0.45, 0.45].map((x, i) => (
          <mesh key={i} material={mats.wood} position={[x, 0.62, 2.05]} rotation={[0.22, 0, 0]}>
            <boxGeometry args={[0.09, 0.09, 1.6]} />
          </mesh>
        ))}
        {/* spoked wheels */}
        {[0, 1].map((i) => (
          <group key={i} ref={reg(i)} position={[i === 0 ? -0.95 : 0.95, 0.72, -0.25]}>
            <mesh material={mats.wood} castShadow>
              <torusGeometry args={[0.68, 0.065, 8, 24]} />
            </mesh>
            <mesh material={mats.hub} rotation={[Math.PI / 2, 0, 0]} position={[i === 0 ? -0.06 : 0.06, 0, 0]}>
              <cylinderGeometry args={[0.13, 0.13, 0.16, 10]} />
            </mesh>
            {Array.from({ length: 6 }, (_, s) => (
              <mesh key={s} material={mats.wood} rotation={[0, 0, (s * Math.PI) / 3]}>
                <boxGeometry args={[0.055, 1.32, 0.055]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    );
  }

  return (
    <group>
      {/* lower body + hood slope */}
      <mesh material={mats.body} position={[0, 0.62, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.78, 0.62, 4.15]} />
      </mesh>
      <mesh material={mats.body} position={[0, 0.78, 1.55]} rotation={[-0.16, 0, 0]} castShadow>
        <boxGeometry args={[1.68, 0.3, 1.35]} />
      </mesh>
      <mesh material={mats.bodyDark} position={[0, 0.42, 2.08]}>
        <boxGeometry args={[1.82, 0.3, 0.16]} />
      </mesh>
      <mesh material={mats.chrome} position={[0, 0.48, -2.1]}>
        <boxGeometry args={[1.84, 0.18, 0.14]} />
      </mesh>
      {/* cabin */}
      <mesh material={mats.glass} position={[0, 1.12, -0.35]} castShadow>
        <boxGeometry args={[1.58, 0.62, 2.05]} />
      </mesh>
      <mesh material={mats.body} position={[0, 1.47, -0.35]} castShadow>
        <boxGeometry args={[1.66, 0.13, 2.15]} />
      </mesh>
      {/* pillars */}
      {[-0.76, 0.76].map((x, i) => (
        <mesh key={i} material={mats.body} position={[x, 1.12, 0.66]} rotation={[-0.25, 0, 0]}>
          <boxGeometry args={[0.09, 0.66, 0.09]} />
        </mesh>
      ))}
      {/* pickup bed */}
      {spec.kind === 'pickup' && (
        <group position={[0, 1.02, -1.45]}>
          {[-0.82, 0.82].map((x, i) => (
            <mesh key={i} material={mats.bodyDark} position={[x, 0, 0]}>
              <boxGeometry args={[0.1, 0.42, 1.35]} />
            </mesh>
          ))}
          <mesh material={mats.bodyDark} position={[0, 0, -0.66]}>
            <boxGeometry args={[1.74, 0.42, 0.1]} />
          </mesh>
          <mesh material={mats.crate} position={[0.2, -0.08, -0.1]}>
            <boxGeometry args={[1.1, 0.55, 0.95]} />
          </mesh>
        </group>
      )}
      {/* grille, lights, mirrors */}
      <mesh position={[0, 0.66, 2.09]}>
        <boxGeometry args={[1.1, 0.28, 0.05]} />
        <meshStandardMaterial color="#2c2f33" roughness={0.5} metalness={0.5} />
      </mesh>
      {[-0.62, 0.62].map((x, i) => (
        <mesh key={'hl' + i} material={headlightMat} position={[x, 0.72, 2.1]}>
          <sphereGeometry args={[0.13, 10, 8]} />
        </mesh>
      ))}
      {[-0.68, 0.68].map((x, i) => (
        <mesh key={'tl' + i} material={mats.tail} position={[x, 0.74, -2.09]}>
          <boxGeometry args={[0.34, 0.14, 0.05]} />
        </mesh>
      ))}
      {[-0.95, 0.95].map((x, i) => (
        <group key={'mir' + i} position={[x, 1.22, 0.62]}>
          <mesh material={mats.chrome}><boxGeometry args={[0.16, 0.12, 0.05]} /></mesh>
        </group>
      ))}
      {/* roof rack + taxi-style sign on moving shuttle */}
      {moving && (
        <group position={[0, 1.62, -0.35]}>
          <mesh material={mats.chrome} position={[0, 0, 0]}><boxGeometry args={[1.3, 0.05, 1.5]} /></mesh>
          <mesh material={headlightMat} position={[0, 0.14, 0]}><boxGeometry args={[0.5, 0.18, 0.3]} /></mesh>
        </group>
      )}
      {carWheel(0, -0.88, 1.35)} {carWheel(1, 0.88, 1.35)} {carWheel(2, -0.88, -1.35)} {carWheel(3, 0.88, -1.35)}
    </group>
  );
}
