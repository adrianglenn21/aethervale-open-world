import { Suspense, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import type { WorldData } from '../../types/game';
import Environment from '../../systems/environment/Environment';
import WorldObjects from './WorldObjects';
import Player from './Player';
import NPC from './NPC';
import InteractionSystem from './InteractionSystem';
import { useGameStore } from '../../stores/gameStore';
import { sound } from '../../systems/audio/SoundEngine';

/** Scales the render resolution up/down to hold a smooth frame rate. */
function AdaptiveResolution() {
  const gl = useThree((s) => s.gl);
  const acc = useRef({ frames: 0, time: 0, cooldown: 0, level: 1.3 });
  useFrame((_, dt) => {
    const settings = useGameStore.getState().settings;
    if (!settings.adaptiveResolution) return;
    const a = acc.current;
    a.frames += 1;
    a.time += dt;
    a.cooldown -= dt;
    if (a.time < 1.6 || a.cooldown > 0) return;
    const fps = a.frames / a.time;
    a.frames = 0; a.time = 0;
    const maxDpr = settings.quality === 'high' ? 1.6 : 1.3;
    if (fps < 38 && a.level > 0.6) {
      a.level = Math.max(0.6, a.level - 0.22);
      gl.setPixelRatio(a.level);
      a.cooldown = 2.5;
    } else if (fps > 57 && a.level < maxDpr) {
      a.level = Math.min(maxDpr, a.level + 0.12);
      gl.setPixelRatio(a.level);
      a.cooldown = 2.5;
    }
    if (a.level > maxDpr) { a.level = maxDpr; gl.setPixelRatio(maxDpr); }
  });
  return null;
}

export default function GameCanvas({ world }: { world: WorldData }) {
  const quality = useGameStore((s) => s.settings.quality);
  const shadows = useGameStore((s) => s.settings.shadows);
  const fov = useGameStore((s) => s.settings.fov);
  const dpr: [number, number] = quality === 'high' ? [1, 1.5] : quality === 'medium' ? [1, 1.25] : [1, 1];

  return (
    <Canvas
      shadows={shadows ? 'soft' : false}
      dpr={dpr}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov, near: 0.1, far: 1800, position: [30, 14, 86] }}
      onPointerDown={() => sound.ensure()}
      className="cursor-grab active:cursor-grabbing"
    >
      <Suspense fallback={null}>
        <AdaptiveResolution />
        <Environment world={world} />
        <WorldObjects world={world} />
        {world.npcs.map((npc) => <NPC key={npc.character.id} spec={npc} world={world} />)}
        <Player world={world} />
        <InteractionSystem world={world} />
      </Suspense>
    </Canvas>
  );
}
