import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { BuildingSpec } from '../../types/game';
import { gableRoofGeometry, hipRoofGeometry, seededJitter } from './BuildingGenerator';
import { plankTexture, shingleTexture, stoneTexture, stripedTexture, signTexture, wrapText } from '../../utils/textures';
import { LIVE } from '../../stores/gameStore';

export default function BuildingMesh({ spec, baseY }: { spec: BuildingSpec; baseY: number }) {
  const doorPivot = useRef<THREE.Group>(null);
  const winMat = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#2d4a55', roughness: 0.25, metalness: 0.35,
    emissive: new THREE.Color('#ffc978'), emissiveIntensity: 0.05,
  }), []);
  const mats = useMemo(() => ({
    wall: new THREE.MeshStandardMaterial({ map: plankTexture(spec.wall), color: spec.wall, roughness: 0.9 }),
    wallPlain: new THREE.MeshStandardMaterial({ color: spec.wall2, roughness: 0.92 }),
    trim: new THREE.MeshStandardMaterial({ map: plankTexture('#6e4f30'), color: '#7d5a38', roughness: 0.9 }),
    darkTrim: new THREE.MeshStandardMaterial({ color: new THREE.Color(spec.trim).offsetHSL(0, 0, -0.08), roughness: 0.9 }),
    roof: new THREE.MeshStandardMaterial({ map: shingleTexture(spec.roof), color: spec.roof, roughness: 0.95 }),
    roofFlat: new THREE.MeshStandardMaterial({ color: spec.roof, roughness: 0.95 }),
    stone: new THREE.MeshStandardMaterial({ map: stoneTexture(), color: spec.stone, roughness: 1 }),
    frame: new THREE.MeshStandardMaterial({ color: '#f3ead6', roughness: 0.7 }),
    iron: new THREE.MeshStandardMaterial({ color: '#33373c', roughness: 0.5, metalness: 0.6 }),
    awning: new THREE.MeshStandardMaterial({ map: stripedTexture('#c94f38', '#f3ead6'), roughness: 0.9, side: THREE.DoubleSide }),
    awning2: new THREE.MeshStandardMaterial({ map: stripedTexture('#3e7ca3', '#f3ead6'), roughness: 0.9, side: THREE.DoubleSide }),
    ivy: new THREE.MeshStandardMaterial({ color: '#416f38', roughness: 1, flatShading: true }),
    ivy2: new THREE.MeshStandardMaterial({ color: '#557f42', roughness: 1, flatShading: true }),
  }), [spec]);

  const gableGeo = useMemo(() => gableRoofGeometry(spec.w + 0.9, spec.roofH, spec.d + 0.9), [spec]);
  const hipGeo = useMemo(() => hipRoofGeometry(spec.w + 0.9, spec.roofH, spec.d + 0.9), [spec]);
  const wallH = spec.floors * spec.floorH;
  const jitter = seededJitter(spec.id);

  useFrame((_, dt) => {
    const night = 1 - LIVE.dayFactor;
    winMat.emissiveIntensity = 0.04 + night * 1.15;
    if (doorPivot.current) {
      const open = LIVE.doorsOpen.get(spec.id) ?? false;
      doorPivot.current.rotation.y = THREE.MathUtils.damp(doorPivot.current.rotation.y, open ? -1.85 : 0, 7, Math.min(dt, 0.05));
    }
  });

  const windowCols = Math.max(2, Math.floor(spec.w / 2.1));
  const floors = Array.from({ length: spec.floors }, (_, i) => i);
  const cols = Array.from({ length: windowCols }, (_, i) => i);
  const sideCols = Math.max(1, Math.floor(spec.d / 2.4) - (spec.floors > 1 ? 0 : 0));
  const sideRows = Array.from({ length: Math.min(sideCols, 3) }, (_, i) => i);
  const isBarn = spec.style === 'barn';
  const winW = spec.bigWindows ? 1.7 : 0.78;
  const winH = spec.bigWindows ? 1.5 : 1.05;

  const renderWindow = (key: string, x: number, y: number, z: number, rotY: number, shutters: boolean, flower = false) => (
    <group key={key} position={[x, y, z]} rotation={[0, rotY, 0]}>
      <mesh material={mats.frame} position={[0, 0, 0.015]}>
        <boxGeometry args={[winW + 0.16, winH + 0.16, 0.05]} />
      </mesh>
      <mesh material={winMat} position={[0, 0, 0.045]}>
        <boxGeometry args={[winW, winH, 0.04]} />
      </mesh>
      <mesh material={mats.frame} position={[0, 0, 0.07]}>
        <boxGeometry args={[0.05, winH, 0.02]} />
      </mesh>
      <mesh material={mats.frame} position={[0, 0, 0.07]}>
        <boxGeometry args={[winW, 0.05, 0.02]} />
      </mesh>
      {shutters && !spec.bigWindows && (
        <>
          <mesh material={mats.roofFlat} position={[-winW / 2 - 0.24, 0, 0.04]}>
            <boxGeometry args={[0.3, winH + 0.05, 0.035]} />
          </mesh>
          <mesh material={mats.roofFlat} position={[winW / 2 + 0.24, 0, 0.04]}>
            <boxGeometry args={[0.3, winH + 0.05, 0.035]} />
          </mesh>
        </>
      )}
      {flower && (
        <group position={[0, -winH / 2 - 0.16, 0.16]}>
          <mesh material={mats.trim}><boxGeometry args={[winW * 0.9, 0.16, 0.16]} /></mesh>
          {[-0.3, 0, 0.3].map((fx, i) => (
            <mesh key={i} position={[fx * winW, 0.14, 0.02]}>
              <sphereGeometry args={[0.11, 8, 6]} />
              <meshStandardMaterial color={['#ff7eb0', '#ffd24d', '#c94f38'][i]} roughness={0.8} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );

  return (
    <group position={[spec.x, baseY, spec.z]} rotation={[0, spec.rotY, 0]}>
      {/* stone foundation */}
      <mesh material={mats.stone} position={[0, 0.18, 0]} receiveShadow castShadow>
        <boxGeometry args={[spec.w + 0.35, 0.95, spec.d + 0.35]} />
      </mesh>
      <mesh material={mats.trim} position={[0, 0.68, 0]}>
        <boxGeometry args={[spec.w + 0.42, 0.1, spec.d + 0.42]} />
      </mesh>
      {/* walls */}
      <mesh material={spec.style === 'modern' || spec.style === 'adobe' ? mats.wallPlain : mats.wall} position={[0, 0.65 + wallH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[spec.w, wallH, spec.d]} />
      </mesh>
      {/* corner timbers + floor bands */}
      {!spec.bigWindows && (
        <>
          {([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([sx, sz], i) => (
            <mesh key={i} material={mats.darkTrim} position={[sx * (spec.w / 2 - 0.02), 0.65 + wallH / 2, sz * (spec.d / 2 - 0.02)]} castShadow>
              <boxGeometry args={[0.2, wallH, 0.2]} />
            </mesh>
          ))}
          {floors.map((f) => (
            <mesh key={f} material={mats.darkTrim} position={[0, 0.65 + (f + 1) * spec.floorH - 0.04, 0]}>
              <boxGeometry args={[spec.w + 0.08, 0.14, spec.d + 0.08]} />
            </mesh>
          ))}
        </>
      )}
      {spec.bigWindows && (
        <mesh material={mats.trim} position={[0, 0.65 + wallH, 0]}>
          <boxGeometry args={[spec.w + 0.5, 0.22, spec.d + 0.5]} />
        </mesh>
      )}

      {/* windows: front + back per floor (skip door bay on ground front) */}
      {floors.map((f) =>
        cols.map((c) => {
          const x = windowCols === 1 ? 0 : -spec.w / 2 + (spec.w * (c + 0.5)) / windowCols;
          const y = 0.65 + f * spec.floorH + spec.floorH * 0.55;
          const isDoorBay = f === 0 && Math.abs(x) < 0.9;
          return (
            <group key={`w-${f}-${c}`}>
              {!isDoorBay && renderWindow(`f${f}${c}`, x, y, spec.d / 2 + 0.02, 0, spec.shutters && jitter > 0.3, f === 0 && !spec.bigWindows)}
              {!isBarn && renderWindow(`b${f}${c}`, x, y, -spec.d / 2 - 0.02, Math.PI, spec.shutters && jitter > 0.5)}
            </group>
          );
        })
      )}
      {/* side windows */}
      {floors.map((f) =>
        sideRows.map((c) => {
          const z = sideCols === 1 ? 0 : -spec.d / 2 + (spec.d * (c + 0.5)) / sideCols;
          const y = 0.65 + f * spec.floorH + spec.floorH * 0.55;
          return (
            <group key={`s-${f}-${c}`}>
              {renderWindow(`sr${f}${c}`, spec.w / 2 + 0.02, y, z, Math.PI / 2, false)}
              {!isBarn && renderWindow(`sl${f}${c}`, -spec.w / 2 - 0.02, y, z, -Math.PI / 2, false)}
            </group>
          );
        })
      )}

      {/* ivy patches climbing the front wall */}
      {[0, 1, 2, 3, 4].map((k) => {
        const fx = ((jitter * (k + 1) * 37.7) % 1) * 2 - 1;
        const fy = 0.9 + ((jitter * (k + 3) * 53.1) % 1) * Math.min(3.2, wallH - 0.6);
        const s = 0.45 + ((jitter * (k + 1) * 71.3) % 1) * 0.55;
        return (
          <mesh key={'ivy' + k} material={k % 2 ? mats.ivy : mats.ivy2} position={[fx * (spec.w / 2 - 0.5), fy, spec.d / 2 + 0.07]} scale={[s, s * 1.35, 0.12]} rotation={[0, 0, fx]}>
            <icosahedronGeometry args={[0.62, 1]} />
          </mesh>
        );
      })}

      {/* door (front, +Z) */}
      <group position={[0, 0.65, spec.d / 2]}>
        <mesh material={mats.frame} position={[0, 0.85, 0.02]}>
          <boxGeometry args={[1.24, 1.95, 0.08]} />
        </mesh>
        {spec.doorInteractive ? (
          <group ref={doorPivot} position={[-0.52, 0, 0.06]}>
            <mesh material={mats.trim} position={[0.52, 0.88, 0]} castShadow>
              <boxGeometry args={[1.04, 1.82, 0.07]} />
            </mesh>
            <mesh material={mats.darkTrim} position={[0.52, 1.35, 0.045]}><boxGeometry args={[0.7, 0.55, 0.02]} /></mesh>
            <mesh material={mats.darkTrim} position={[0.52, 0.5, 0.045]}><boxGeometry args={[0.7, 0.5, 0.02]} /></mesh>
            <mesh material={mats.iron} position={[0.88, 0.9, 0.08]}><sphereGeometry args={[0.055, 8, 6]} /></mesh>
          </group>
        ) : (
          <group position={[0, 0, 0.06]}>
            <mesh material={mats.trim} position={[0, 0.88, 0]} castShadow>
              <boxGeometry args={[1.04, 1.82, 0.07]} />
            </mesh>
            <mesh material={mats.iron} position={[0.36, 0.9, 0.06]}><sphereGeometry args={[0.055, 8, 6]} /></mesh>
          </group>
        )}
        {/* step + lantern */}
        <mesh material={mats.stone} position={[0, -0.18, 0.35]}>
          <boxGeometry args={[1.5, 0.22, 0.7]} />
        </mesh>
        <mesh material={mats.iron} position={[0.85, 1.75, 0.14]}>
          <boxGeometry args={[0.05, 0.05, 0.22]} />
        </mesh>
        <mesh material={winMat} position={[0.85, 1.58, 0.22]}>
          <boxGeometry args={[0.16, 0.22, 0.16]} />
        </mesh>
      </group>

      {/* barn X-brace door override */}
      {isBarn && (
        <group position={[0, 1.55, spec.d / 2 + 0.12]}>
          <mesh material={mats.frame} rotation={[0, 0, 0.72]}><boxGeometry args={[3.4, 0.28, 0.05]} /></mesh>
          <mesh material={mats.frame} rotation={[0, 0, -0.72]}><boxGeometry args={[3.4, 0.28, 0.05]} /></mesh>
        </group>
      )}

      {/* porch for lodge/cottage/farmhouse */}
      {(spec.style === 'lodge' || spec.style === 'cottage' || spec.style === 'farmhouse') && (
        <group position={[0, 0, spec.d / 2]}>
          {[-spec.w / 2 + 0.4, spec.w / 2 - 0.4].map((x, i) => (
            <mesh key={i} material={mats.trim} position={[x, 1.35, 0.95]} castShadow>
              <cylinderGeometry args={[0.09, 0.11, 2.1, 8]} />
            </mesh>
          ))}
          <mesh material={mats.roof} position={[0, 2.55, 0.55]} rotation={[0.32, 0, 0]} castShadow>
            <boxGeometry args={[spec.w * 0.92, 0.09, 1.5]} />
          </mesh>
          <mesh material={mats.trim} position={[0, 0.42, 0.95]}>
            <boxGeometry args={[spec.w * 0.92, 0.09, 1.15]} />
          </mesh>
        </group>
      )}

      {/* shop awning + hanging sign */}
      {spec.awning && (
        <group position={[0, 2.35, spec.d / 2]}>
          <mesh material={spec.id === 'shop' ? mats.awning : mats.awning2} position={[0, 0, 0.85]} rotation={[0.42, 0, 0]} castShadow>
            <boxGeometry args={[spec.w * 0.94, 0.06, 1.9]} />
          </mesh>
          {[-spec.w / 2 + 0.6, spec.w / 2 - 0.6].map((x, i) => (
            <mesh key={i} material={mats.iron} position={[x, -0.55, 1.55]}>
              <cylinderGeometry args={[0.035, 0.035, 1.15, 6]} />
            </mesh>
          ))}
        </group>
      )}
      {(spec.style === 'shop' || spec.style === 'workshop') && (
        <group position={[spec.w / 2 + 0.55, 2.7, spec.d / 2 - 0.4]}>
          <mesh material={mats.trim} position={[0, 0.25, 0]}><boxGeometry args={[0.06, 0.06, 0.9]} /></mesh>
          <mesh position={[0, -0.25, 0.45]}>
            <boxGeometry args={[0.06, 1.5, 1.1]} />
            <meshStandardMaterial map={signTexture(spec.style === 'shop' ? 'GENERAL STORE' : 'EMBERFORGE', wrapText(spec.name, 18))} roughness={0.9} />
          </mesh>
        </group>
      )}

      {/* balcony */}
      {spec.balcony && spec.floors >= 2 && (
        <group position={[0, 0.65 + spec.floorH, spec.d / 2]}>
          <mesh material={mats.trim} position={[0, 0, 0.62]} castShadow>
            <boxGeometry args={[spec.w * 0.62, 0.1, 1.25]} />
          </mesh>
          <mesh material={mats.darkTrim} position={[0, 0.55, 1.2]}>
            <boxGeometry args={[spec.w * 0.62, 0.07, 0.07]} />
          </mesh>
          {Array.from({ length: 9 }, (_, i) => (
            <mesh key={i} material={mats.darkTrim} position={[-spec.w * 0.28 + i * spec.w * 0.07, 0.28, 1.2]}>
              <boxGeometry args={[0.05, 0.55, 0.05]} />
            </mesh>
          ))}
          {[-0.24, 0.24].map((fx, i) => (
            <mesh key={i} material={mats.darkTrim} position={[fx * spec.w, -0.28, 0.5]} rotation={[0.5, 0, 0]}>
              <boxGeometry args={[0.09, 0.7, 0.09]} />
            </mesh>
          ))}
        </group>
      )}

      {/* adobe vigas */}
      {spec.style === 'adobe' && (
        <group position={[0, 0.65 + wallH - 0.25, spec.d / 2]}>
          {Array.from({ length: 6 }, (_, i) => (
            <mesh key={i} material={mats.trim} rotation={[Math.PI / 2, 0, 0]} position={[-spec.w / 2 + 0.8 + i * (spec.w - 1.6) / 5, 0, 0.25]}>
              <cylinderGeometry args={[0.09, 0.09, 0.6, 8]} />
            </mesh>
          ))}
        </group>
      )}

      {/* boathouse dock */}
      {spec.style === 'boathouse' && (
        <group position={[0, -0.1, spec.d / 2]}>
          <mesh material={mats.trim} position={[0, 0.25, 2.6]} receiveShadow>
            <boxGeometry args={[2.2, 0.12, 5.2]} />
          </mesh>
          {[-4.4, 0, 4.4].map((dx, i) => (
            <mesh key={i} material={mats.trim} position={[dx / 4.4 * 0.9, -0.2, 2.2 + i * 1.4]}>
              <cylinderGeometry args={[0.09, 0.09, 0.9, 6]} />
            </mesh>
          ))}
        </group>
      )}

      {/* roof */}
      <group position={[0, 0.65 + wallH, 0]}>
        {spec.roofType === 'gable' || spec.roofType === 'steep' ? (
          <mesh material={mats.roof} geometry={gableGeo} position={[0, 0, 0]} castShadow receiveShadow />
        ) : spec.roofType === 'hip' ? (
          <mesh material={mats.roof} geometry={hipGeo} castShadow receiveShadow />
        ) : (
          <group>
            <mesh material={mats.roofFlat} position={[0, 0.14, 0]} castShadow>
              <boxGeometry args={[spec.w + 0.45, 0.22, spec.d + 0.45]} />
            </mesh>
            {/* parapet */}
            <mesh material={mats.wallPlain} position={[0, 0.42, spec.d / 2 + 0.12]}><boxGeometry args={[spec.w + 0.3, 0.4, 0.18]} /></mesh>
            <mesh material={mats.wallPlain} position={[0, 0.42, -spec.d / 2 - 0.12]}><boxGeometry args={[spec.w + 0.3, 0.4, 0.18]} /></mesh>
            <mesh material={mats.wallPlain} position={[spec.w / 2 + 0.12, 0.42, 0]}><boxGeometry args={[0.18, 0.4, spec.d + 0.3]} /></mesh>
            <mesh material={mats.wallPlain} position={[-spec.w / 2 - 0.12, 0.42, 0]}><boxGeometry args={[0.18, 0.4, spec.d + 0.3]} /></mesh>
            <mesh material={mats.iron} position={[spec.w * 0.22, 0.55, 0]}>
              <boxGeometry args={[1.1, 0.65, 0.8]} />
            </mesh>
          </group>
        )}
        {spec.chimney && spec.roofType !== 'flat' && (
          <group position={[spec.w * 0.26, spec.roofType === 'hip' ? spec.roofH * 0.42 : spec.roofH * 0.62, 0]}>
            <mesh material={mats.stone} castShadow>
              <boxGeometry args={[0.62, 1.7, 0.62]} />
            </mesh>
            <mesh material={mats.stone} position={[0, 0.92, 0]}>
              <boxGeometry args={[0.85, 0.18, 0.85]} />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
}
