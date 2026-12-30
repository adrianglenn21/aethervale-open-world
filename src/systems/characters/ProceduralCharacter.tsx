import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { CharacterSpec } from '../../types/game';

export interface AnimState {
  speed: number;       // horizontal m/s
  vy: number;
  grounded: boolean;
  talking: boolean;
  sprint: boolean;
}

export const idleAnim = (): AnimState => ({ speed: 0, vy: 0, grounded: true, talking: false, sprint: false });

function mat(color: string, rough = 0.85) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02 });
}

/**
 * Articulated procedural human: capsule limbs on pivot groups, layered
 * clothing, hairstyle variants and accessories. Animation is a procedural
 * gait (swing, knee flex, counter arm-swing, bob, lean, breathing) with
 * airborne and talking/waving states — no external rig required.
 */
export default function ProceduralCharacter({ spec, anim }: { spec: CharacterSpec; anim: React.MutableRefObject<AnimState> }) {
  const root = useRef<THREE.Group>(null!);
  const hips = useRef<THREE.Group>(null!);
  const torso = useRef<THREE.Group>(null!);
  const headG = useRef<THREE.Group>(null!);
  const armL = useRef<THREE.Group>(null!);
  const armR = useRef<THREE.Group>(null!);
  const foreL = useRef<THREE.Group>(null!);
  const foreR = useRef<THREE.Group>(null!);
  const legL = useRef<THREE.Group>(null!);
  const legR = useRef<THREE.Group>(null!);
  const shinL = useRef<THREE.Group>(null!);
  const shinR = useRef<THREE.Group>(null!);
  const phase = useRef(Math.random() * 6);
  const cast = (m: THREE.Object3D) => m.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  const mats = useMemo(() => ({
    skin: mat(spec.skin, 0.65),
    skinDark: mat(new THREE.Color(spec.skin).offsetHSL(0, 0, -0.07).getStyle()),
    hair: mat(spec.hairColor, 0.95),
    shirt: mat(spec.shirt),
    shirtDark: mat(new THREE.Color(spec.shirt).offsetHSL(0, 0, -0.09).getStyle()),
    pants: mat(spec.pants),
    shoes: mat(spec.shoes, 0.7),
    dark: mat('#26221f', 0.6),
    acc: mat(spec.accessoryColor),
    accDark: mat(new THREE.Color(spec.accessoryColor).offsetHSL(0, 0, -0.1).getStyle()),
    pack: mat(spec.id === 'player' ? '#c94f38' : spec.accessoryColor),
    fur: mat('#d9c9a8', 1),
    leather: mat('#6e4f30', 0.85),
    metal: mat('#9aa0a6', 0.4),
    gold: new THREE.MeshStandardMaterial({ color: '#d9a03c', roughness: 0.35, metalness: 0.75 }),
    wood: mat('#8a6844', 1),
    mantle: mat(spec.id === 'player' ? '#3e6b9e' : spec.accessoryColor, 0.95),
    skirt: new THREE.MeshStandardMaterial({ color: new THREE.Color(spec.shirt).offsetHSL(0, 0.02, -0.04), roughness: 0.95, side: THREE.DoubleSide }),
  }), [spec]);
  const isPlayer = spec.id === 'player';

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const a = anim.current;
    const t = state.clock.elapsedTime;
    phase.current += dt * (2.1 + a.speed * 1.55);
    const ph = phase.current;
    const walkF = THREE.MathUtils.clamp(a.speed / 5.2, 0, 1.35);
    const swing = Math.sin(ph) * 0.72 * Math.min(walkF, 1.15);
    const damp = (o: THREE.Object3D, x: number, y: number, z: number, tx: number, ty: number, tz: number, s = 14) => {
      o.rotation.set(THREE.MathUtils.damp(o.rotation.x, tx, s, dt), THREE.MathUtils.damp(o.rotation.y, ty, s, dt), THREE.MathUtils.damp(o.rotation.z, tz, s, dt));
      if (x !== 0) o.position.x = THREE.MathUtils.damp(o.position.x, x, s, dt);
      if (y !== 0) o.position.y = THREE.MathUtils.damp(o.position.y, y, s, dt);
      if (z !== 0) o.position.z = THREE.MathUtils.damp(o.position.z, z, s, dt);
    };

    if (!a.grounded) {
      // airborne: legs tucked, arms flung out for balance
      damp(legL.current, 0, 0, 0, -0.55, 0, 0.06);
      damp(legR.current, 0, 0, 0, 0.35, 0, -0.06);
      damp(shinL.current, 0, 0, 0, 1.0, 0, 0);
      damp(shinR.current, 0, 0, 0, 0.55, 0, 0);
      damp(armL.current, 0, 0, 0, -0.5, 0, -0.85);
      damp(armR.current, 0, 0, 0, -0.5, 0, 0.85);
      damp(foreL.current, 0, 0, 0, -0.5, 0, 0);
      damp(foreR.current, 0, 0, 0, -0.5, 0, 0);
      damp(torso.current, 0, 0, 0, a.vy > 2 ? -0.12 : 0.22, 0, 0);
      hips.current.position.y = THREE.MathUtils.damp(hips.current.position.y, 0.98, 10, dt);
    } else if (walkF > 0.04) {
      damp(legL.current, 0, 0, 0, -swing, 0, 0.02);
      damp(legR.current, 0, 0, 0, swing, 0, -0.02);
      damp(shinL.current, 0, 0, 0, Math.max(0.06, Math.sin(ph + 1.9)) * 0.95 * walkF + 0.05, 0, 0);
      damp(shinR.current, 0, 0, 0, Math.max(0.06, Math.sin(ph + Math.PI + 1.9)) * 0.95 * walkF + 0.05, 0, 0);
      damp(armL.current, 0, 0, 0, swing * 0.8, 0, -0.08);
      damp(armR.current, 0, 0, 0, -swing * 0.8, 0, 0.08 + (a.talking ? 2.35 + Math.sin(t * 11) * 0.3 : 0));
      damp(foreL.current, 0, 0, 0, -0.35 - Math.max(0, Math.sin(ph)) * 0.3 * walkF, 0, 0);
      damp(foreR.current, 0, 0, 0, a.talking ? -0.25 + Math.sin(t * 11) * 0.25 : -0.35 - Math.max(0, -Math.sin(ph)) * 0.3 * walkF, 0, 0);
      damp(torso.current, 0, 0, 0, 0.05 + walkF * (a.sprint ? 0.24 : 0.1), 0, Math.sin(ph) * 0.045 * walkF);
      hips.current.position.y = THREE.MathUtils.damp(hips.current.position.y, 0.98 + Math.abs(Math.sin(ph)) * 0.055 * Math.min(walkF, 1.2), 16, dt);
      hips.current.rotation.y = Math.sin(ph) * 0.07 * walkF;
    } else {
      // idle: breathing, weight shift, occasional head turns
      const breathe = Math.sin(t * 1.55 + phase.current * 0.01);
      damp(legL.current, 0, 0, 0, 0.02, 0, 0.045);
      damp(legR.current, 0, 0, 0, -0.02, 0, -0.045);
      damp(shinL.current, 0, 0, 0, 0.06, 0, 0);
      damp(shinR.current, 0, 0, 0, 0.06, 0, 0);
      const wave = a.talking ? 2.5 + Math.sin(t * 9) * 0.32 : 0;
      damp(armL.current, 0, 0, 0, Math.sin(t * 0.9) * 0.05, 0, -0.1 - breathe * 0.02);
      damp(armR.current, 0, 0, 0, a.talking ? -0.35 : Math.cos(t * 0.8) * 0.05, 0, 0.1 + wave + breathe * 0.02);
      damp(foreL.current, 0, 0, 0, -0.18 + breathe * 0.05, 0, 0);
      damp(foreR.current, 0, 0, 0, a.talking ? -0.35 + Math.sin(t * 9) * 0.3 : -0.18, 0, 0);
      damp(torso.current, 0, 0, 0, 0.02 + breathe * 0.012, 0, 0);
      hips.current.position.y = THREE.MathUtils.damp(hips.current.position.y, 0.98 + breathe * 0.008, 8, dt);
      hips.current.rotation.y = THREE.MathUtils.damp(hips.current.rotation.y, 0, 6, dt);
    }
    // head: gentle look-around when idle, nod when talking
    const headYaw = a.talking ? 0 : walkF < 0.05 ? Math.sin(t * 0.35 + phase.current) * 0.35 : 0;
    const headPitch = a.talking ? Math.sin(t * 2.4) * 0.07 : a.grounded ? 0.05 : -0.12;
    headG.current.rotation.y = THREE.MathUtils.damp(headG.current.rotation.y, headYaw, 5, dt);
    headG.current.rotation.x = THREE.MathUtils.damp(headG.current.rotation.x, headPitch, 6, dt);
    torso.current.scale.y = 1 + (a.grounded && walkF < 0.05 ? Math.sin(t * 1.55 + phase.current * 0.01) * 0.012 : 0);
  });

  const b = spec.build;
  return (
    <group ref={(g) => { if (g) { root.current = g; cast(g); } }} scale={spec.scale}>
      <group ref={hips} position={[0, 0.98, 0]}>
        {/* pelvis */}
        <mesh material={mats.pants} scale={[1, 0.72, 0.78]} position={[0, 0, 0]}>
          <sphereGeometry args={[0.185 * b, 14, 10]} />
        </mesh>
        {/* legs */}
        {([{ pivot: legL, shin: shinL, side: -1 }, { pivot: legR, shin: shinR, side: 1 }]).map(({ pivot, shin, side }, i) => (
          <group key={i} ref={pivot} position={[side * 0.105 * b, -0.03, 0]}>
            <mesh material={mats.pants} position={[0, -0.21, 0]}>
              <capsuleGeometry args={[0.082 * b, 0.26, 4, 10]} />
            </mesh>
            <group ref={shin} position={[0, -0.44, 0]}>
              <mesh material={mats.pants} position={[0, -0.19, 0]}>
                <capsuleGeometry args={[0.064 * b, 0.22, 4, 10]} />
              </mesh>
              {/* boot shaft + fur cuff + wraps */}
              <mesh material={mats.shoes} position={[0, -0.3, 0]}>
                <cylinderGeometry args={[0.078 * b, 0.085 * b, 0.34, 10]} />
              </mesh>
              <mesh material={mats.fur} position={[0, -0.155, 0]}>
                <cylinderGeometry args={[0.088 * b, 0.082 * b, 0.1, 10]} />
              </mesh>
              {[0.02, -0.07].map((wy, wi) => (
                <mesh key={wi} material={mats.leather} position={[0, wy - 0.05, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.07 * b, 0.018, 6, 12]} />
                </mesh>
              ))}
              <mesh material={mats.shoes} position={[0, -0.45, 0.07]} castShadow>
                <boxGeometry args={[0.115 * b, 0.08, 0.28]} />
              </mesh>
            </group>
          </group>
        ))}
        {/* torso */}
        <group ref={torso} position={[0, 0.06, 0]}>
          <mesh material={mats.shirt} position={[0, 0.27, 0]}>
            <cylinderGeometry args={[0.185 * b, 0.145 * b, 0.56, 14]} />
          </mesh>
          <mesh material={mats.shirt} scale={[1.25, 0.62, 0.85]} position={[0, 0.5, 0]}>
            <sphereGeometry args={[0.17 * b, 14, 10]} />
          </mesh>
          {/* belt + hem */}
          <mesh material={mats.dark} position={[0, 0.02, 0]}>
            <cylinderGeometry args={[0.152 * b, 0.158 * b, 0.09, 14]} />
          </mesh>
          <mesh material={mats.shirtDark} position={[0, 0.1, 0]}>
            <cylinderGeometry args={[0.15 * b, 0.155 * b, 0.07, 14]} />
          </mesh>
          {/* tunic skirt flare */}
          <mesh material={mats.skirt} position={[0, -0.06, 0]}>
            <cylinderGeometry args={[0.165 * b, 0.255 * b, 0.38, 14, 1, true]} />
          </mesh>
          {/* shoulder mantle (player + hatted travelers) */}
          {(isPlayer || spec.accessory === 'hat') && (
            <mesh material={mats.mantle} position={[0, 0.52, 0]}>
              <cylinderGeometry args={[0.125 * b, 0.265 * b, 0.24, 14, 1, true]} />
            </mesh>
          )}
          {/* diagonal chest strap for satchel wearers */}
          {(isPlayer || spec.accessory === 'satchel') && (
            <mesh material={mats.leather} position={[0.01, 0.3, 0.175 * b]} rotation={[0, 0, 0.62]}>
              <boxGeometry args={[0.085, 0.66, 0.028]} />
            </mesh>
          )}
          {/* belt buckle + hip pouches */}
          <mesh material={mats.gold} position={[0, 0.02, 0.155 * b]}>
            <boxGeometry args={[0.11, 0.075, 0.03]} />
          </mesh>
          <mesh material={mats.leather} position={[-0.19 * b, -0.03, 0.03]} rotation={[0, 0.3, 0]}>
            <boxGeometry args={[0.13, 0.17, 0.08]} />
          </mesh>
          <mesh material={mats.leather} position={[0.19 * b, -0.03, 0.03]} rotation={[0, -0.3, 0]}>
            <boxGeometry args={[0.13, 0.17, 0.08]} />
          </mesh>
          {/* backpack (player) / satchel / scarf */}
          {spec.accessory === 'backpack' && (
            <group position={[0, 0.3, -0.225]}>
              <mesh material={mats.pack} position={[0, 0, 0]}>
                <boxGeometry args={[0.36, 0.46, 0.19]} />
              </mesh>
              <mesh material={mats.accDark} position={[0, 0.16, -0.02]}>
                <boxGeometry args={[0.38, 0.16, 0.21]} />
              </mesh>
              <mesh material={mats.acc} position={[0, -0.1, -0.115]}>
                <boxGeometry args={[0.24, 0.2, 0.06]} />
              </mesh>
              <mesh material={mat('#7a6248')} rotation={[0, 0, Math.PI / 2]} position={[0, 0.3, 0.02]}>
                <cylinderGeometry args={[0.055, 0.055, 0.4, 8]} />
              </mesh>
              <mesh material={mats.accDark} position={[-0.12, 0.3, 0.13]}>
                <boxGeometry args={[0.07, 0.44, 0.03]} />
              </mesh>
              <mesh material={mats.accDark} position={[0.12, 0.3, 0.13]}>
                <boxGeometry args={[0.07, 0.44, 0.03]} />
              </mesh>
            </group>
          )}
          {spec.accessory === 'satchel' && (
            <group position={[0.24 * b, -0.02, 0.03]}>
              <mesh material={mats.acc}>
                <boxGeometry args={[0.16, 0.2, 0.08]} />
              </mesh>
              <mesh material={mats.accDark} position={[0, 0.03, 0.045]}>
                <boxGeometry args={[0.17, 0.09, 0.02]} />
              </mesh>
            </group>
          )}
          {spec.accessory === 'scarf' && (
            <group position={[0, 0.56, 0]}>
              <mesh material={mats.acc} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.115, 0.05, 8, 16]} />
              </mesh>
              <mesh material={mats.acc} position={[0.08, -0.16, 0.1]} rotation={[0.15, 0, 0.1]}>
                <boxGeometry args={[0.09, 0.26, 0.03]} />
              </mesh>
            </group>
          )}
          {/* arms */}
          {([{ shoulder: armL, fore: foreL, side: -1 }, { shoulder: armR, fore: foreR, side: 1 }]).map(({ shoulder, fore, side }, i) => {
            return (
              <group key={i} ref={shoulder} position={[side * 0.225 * b, 0.52, 0]}>
                <mesh material={mats.shirt} position={[0, -0.13, 0]}>
                  <capsuleGeometry args={[0.072 * b, 0.15, 4, 10]} />
                </mesh>
                <group ref={fore} position={[0, -0.3, 0]}>
                  {/* rolled sleeve cuff */}
                  <mesh material={mats.shirtDark} position={[0, -0.03, 0]}>
                    <cylinderGeometry args={[0.068 * b, 0.072 * b, 0.09, 10]} />
                  </mesh>
                  <mesh material={mats.skin} position={[0, -0.14, 0]}>
                    <capsuleGeometry args={[0.053 * b, 0.15, 4, 10]} />
                  </mesh>
                  {/* leather bracer on the right forearm of player / fisher / smith */}
                  {side === 1 && (isPlayer || spec.id === 'npc-fisher' || spec.id === 'npc-smith') && (
                    <mesh material={mats.leather} position={[0, -0.17, 0]}>
                      <cylinderGeometry args={[0.066 * b, 0.06 * b, 0.17, 10]} />
                    </mesh>
                  )}
                  <mesh material={mats.skin} scale={[0.9, 1.15, 0.55]} position={[0, -0.31, 0.01]}>
                    <sphereGeometry args={[0.055 * b, 10, 8]} />
                  </mesh>
                  {/* player hand tool: camp hatchet carried low */}
                  {isPlayer && side === 1 && (
                    <group position={[0, -0.32, 0.03]} rotation={[0.35, 0, 0.12]}>
                      <mesh material={mats.wood} position={[0, -0.16, 0]}>
                        <cylinderGeometry args={[0.024, 0.028, 0.52, 8]} />
                      </mesh>
                      <mesh material={mats.metal} position={[0.05, -0.4, 0]}>
                        <boxGeometry args={[0.17, 0.1, 0.035]} />
                      </mesh>
                      <mesh material={mats.wood} position={[0, 0.03, 0]}>
                        <sphereGeometry args={[0.032, 8, 6]} />
                      </mesh>
                    </group>
                  )}
                  {/* fisher's rod */}
                  {spec.id === 'npc-fisher' && side === 1 && (
                    <group position={[0, -0.32, 0.02]} rotation={[-0.85, 0, 0.1]}>
                      <mesh material={mats.wood} position={[0, 0.55, 0]}>
                        <cylinderGeometry args={[0.012, 0.02, 1.7, 6]} />
                      </mesh>
                      <mesh material={mats.metal} position={[0, 1.42, 0]}>
                        <sphereGeometry args={[0.025, 6, 5]} />
                      </mesh>
                    </group>
                  )}
                </group>
              </group>
            );
          })}
          {/* neck + head */}
          <mesh material={mats.skin} position={[0, 0.6, 0]}>
            <cylinderGeometry args={[0.055, 0.065, 0.12, 10]} />
          </mesh>
          <group ref={headG} position={[0, 0.64, 0]}>
            <mesh material={mats.skin} scale={[0.88, 1.06, 0.94]} position={[0, 0.135, 0]}>
              <sphereGeometry args={[0.155, 18, 14]} />
            </mesh>
            {/* ears, nose, eyes, brows */}
            <mesh material={mats.skinDark} position={[-0.145, 0.13, 0]}><sphereGeometry args={[0.035, 8, 6]} /></mesh>
            <mesh material={mats.skinDark} position={[0.145, 0.13, 0]}><sphereGeometry args={[0.035, 8, 6]} /></mesh>
            <mesh material={mats.skinDark} position={[0, 0.11, 0.155]}><sphereGeometry args={[0.032, 8, 6]} /></mesh>
            <mesh material={mats.dark} position={[-0.058, 0.17, 0.145]}><sphereGeometry args={[0.02, 8, 6]} /></mesh>
            <mesh material={mats.dark} position={[0.058, 0.17, 0.145]}><sphereGeometry args={[0.02, 8, 6]} /></mesh>
            <mesh material={mats.hair} position={[-0.06, 0.215, 0.14]} rotation={[0, 0, 0.15]}><boxGeometry args={[0.055, 0.012, 0.02]} /></mesh>
            <mesh material={mats.hair} position={[0.06, 0.215, 0.14]} rotation={[0, 0, -0.15]}><boxGeometry args={[0.055, 0.012, 0.02]} /></mesh>
            <mesh material={mats.skinDark} position={[0, 0.055, 0.14]} rotation={[0.3, 0, 0]}><boxGeometry args={[0.05, 0.01, 0.015]} /></mesh>
            {/* hairstyles */}
            {(spec.hair === 'cap' || spec.hair === 'bun' || spec.hair === 'long' || spec.hair === 'ponytail') && (
              <mesh material={mats.hair} scale={[0.98, 0.78, 1.02]} position={[0, 0.2, -0.025]}>
                <sphereGeometry args={[0.172, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
              </mesh>
            )}
            {spec.hair === 'bun' && <mesh material={mats.hair} position={[0, 0.325, -0.09]}><sphereGeometry args={[0.068, 10, 8]} /></mesh>}
            {(spec.hair === 'bun' || spec.hair === 'ponytail') && (
              <>
                <mesh material={mats.hair} position={[-0.125, 0.04, 0.075]} rotation={[0.15, 0, 0.08]}><boxGeometry args={[0.035, 0.24, 0.03]} /></mesh>
                <mesh material={mats.hair} position={[0.125, 0.04, 0.075]} rotation={[0.15, 0, -0.08]}><boxGeometry args={[0.035, 0.24, 0.03]} /></mesh>
              </>
            )}
            {spec.hair === 'long' && <mesh material={mats.hair} position={[0, 0.08, -0.145]}><boxGeometry args={[0.24, 0.34, 0.07]} /></mesh>}
            {spec.hair === 'ponytail' && (
              <group position={[0, 0.3, -0.14]} rotation={[0.5, 0, 0]}>
                <mesh material={mats.hair} position={[0, -0.12, 0]}><capsuleGeometry args={[0.045, 0.2, 4, 8]} /></mesh>
              </group>
            )}
            {spec.hair === 'mohawk' && <mesh material={mats.hair} position={[0, 0.3, -0.01]}><boxGeometry args={[0.05, 0.14, 0.26]} /></mesh>}
            {spec.accessory === 'hat' && (
              <group position={[0, 0.27, 0]}>
                <mesh material={mats.acc} position={[0, -0.01, 0]}><cylinderGeometry args={[0.21, 0.23, 0.03, 16]} /></mesh>
                <mesh material={mats.acc} position={[0, 0.07, 0]}><cylinderGeometry args={[0.11, 0.135, 0.14, 14]} /></mesh>
                <mesh material={mats.accDark} position={[0, 0.02, 0]}><cylinderGeometry args={[0.14, 0.145, 0.04, 14]} /></mesh>
              </group>
            )}
            {spec.accessory === 'cap' && (
              <group position={[0, 0.24, 0.01]}>
                <mesh material={mats.acc}><sphereGeometry args={[0.17, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5]} /></mesh>
                <mesh material={mats.acc} position={[0, -0.015, 0.18]}><boxGeometry args={[0.16, 0.02, 0.13]} /></mesh>
              </group>
            )}
          </group>
        </group>
      </group>
    </group>
  );
}
