import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { NPCSpec, WorldData } from '../../types/game';
import ProceduralCharacter, { type AnimState, idleAnim } from '../../systems/characters/ProceduralCharacter';
import { LIVE, useGameStore } from '../../stores/gameStore';
import { angleLerp } from '../../utils/noise';

/**
 * Villager AI: wander around a home anchor, pause to idle, turn to face the
 * player within conversational range and wave while "talking".
 */
export default function NPC({ spec, world }: { spec: NPCSpec; world: WorldData }) {
  const group = useRef<THREE.Group>(null!);
  const anim = useRef<AnimState>(idleAnim());
  const state = useRef({
    pos: new THREE.Vector3(spec.home.x, world.heightAt(spec.home.x, spec.home.z), spec.home.z),
    target: new THREE.Vector3(spec.home.x, 0, spec.home.z),
    yaw: Math.random() * Math.PI * 2,
    wait: 1 + Math.random() * 3,
    speedFactor: 0.85 + Math.random() * 0.5,
    moving: false,
  });

  const pickTarget = () => {
    const s = state.current;
    for (let tries = 0; tries < 6; tries++) {
      const a = Math.random() * Math.PI * 2;
      const r = spec.wanderRadius * (0.35 + Math.random() * 0.65);
      const x = spec.home.x + Math.cos(a) * r;
      const z = spec.home.z + Math.sin(a) * r;
      if (world.heightAt(x, z) > 1.7 && world.roadDistAt(x, z) > 1.2) {
        s.target.set(x, 0, z);
        return;
      }
    }
    s.target.set(spec.home.x, 0, spec.home.z);
  };
  useMemo(pickTarget, []); // initial target (runs once)

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const mode = useGameStore.getState().mode;
    const s = state.current;
    const now = performance.now() / 1000;
    const player = LIVE.playerPos;
    const dxP = player.x - s.pos.x, dzP = player.z - s.pos.z;
    const distP = Math.hypot(dxP, dzP);
    const reacting = distP < 4.2 && (LIVE.npcReactUntil.get(spec.character.id) ?? 0) > now;
    const nearPlayer = distP < 3.1;

    let speed = 0;
    if (mode !== 'paused') {
      if (nearPlayer) {
        // face the player, stop and listen
        const want = Math.atan2(dxP, dzP);
        s.yaw = angleLerp(s.yaw, want, 1 - Math.exp(-dt * 7));
        s.wait = Math.max(s.wait, 0.6);
      } else if (s.wait > 0) {
        s.wait -= dt;
        if (s.wait <= 0) pickTarget();
      } else {
        const dx = s.target.x - s.pos.x, dz = s.target.z - s.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.5) {
          s.wait = 1.5 + Math.random() * 4.5;
          s.moving = false;
        } else {
          const wantSpeed = (spec.character.scale < 0.8 ? 1.55 : 1.15) * s.speedFactor;
          speed = wantSpeed;
          s.pos.x += (dx / d) * wantSpeed * dt;
          s.pos.z += (dz / d) * wantSpeed * dt;
          s.yaw = angleLerp(s.yaw, Math.atan2(dx, dz), 1 - Math.exp(-dt * 6));
          s.moving = true;
        }
      }
    }

    const groundY = world.heightAt(s.pos.x, s.pos.z);
    s.pos.y = groundY;
    group.current?.position.copy(s.pos);
    if (group.current) group.current.rotation.y = s.yaw;
    anim.current.speed = speed;
    anim.current.grounded = true;
    anim.current.vy = 0;
    anim.current.talking = reacting;
    anim.current.sprint = false;
    LIVE.npcPositions.set(spec.character.id, { x: s.pos.x, y: s.pos.y, z: s.pos.z });
  });

  return (
    <group ref={group}>
      <ProceduralCharacter spec={spec.character} anim={anim} />
    </group>
  );
}
