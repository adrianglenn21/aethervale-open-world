import { useEffect, useMemo, useRef } from 'react';
import type { WorldData } from '../../types/game';
import { LIVE, useGameStore } from '../../stores/gameStore';
import { WATER_Y, LAKE, VILLAGE, WATERFALL, HAMLET } from '../../systems/world/WorldGenerator';

const SIZE = 168;
const WORLD_EXTENT = 265;

function toMap(x: number, z: number) {
  return {
    x: ((x + WORLD_EXTENT) / (WORLD_EXTENT * 2)) * SIZE,
    y: ((z + WORLD_EXTENT) / (WORLD_EXTENT * 2)) * SIZE,
  };
}

/** Canvas minimap: terrain sampled from the same height function the 3D world uses. */
export default function MiniMap({ world }: { world: WorldData }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const terrainCanvas = useMemo(() => {
    const N = 106;
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(N, N);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = ((i / (N - 1)) * 2 - 1) * WORLD_EXTENT;
        const z = ((j / (N - 1)) * 2 - 1) * WORLD_EXTENT;
        const h = world.heightAt(x, z);
        const m = world.moistureAt(x, z);
        let r: number, g: number, b: number;
        const inLake = Math.hypot(x - LAKE.x, z - LAKE.z) < 62 && h < WATER_Y + 0.4;
        const inPond = Math.hypot(x - 108, z + 60) < 17 && h < 0.85;
        if (inLake || inPond) { r = 46; g = 118; b = 150; }
        else if (h < WATER_Y) { r = 96; g = 134; b = 68; }
        else if (h < WATER_Y + 1.1) { [r, g, b] = [222, 207, 160]; }
        else if (h > 30) { [r, g, b] = [232, 238, 242]; }
        else if (h > 20) { const t = Math.min(1, (h - 20) / 16); [r, g, b] = [116 + (232 - 116) * t * 0.4, 118 + (238 - 118) * t * 0.4, 104 + (242 - 104) * t * 0.4]; }
        else {
          const dry = Math.max(0, 0.55 - m);
          r = 84 + dry * 180; g = 138 - dry * 30; b = 62 + dry * 20;
          const desert = (x > 85 && z > 85) ? 1 : 0;
          if (desert) { r = 205; g = 176; b = 120; }
        }
        const idx = (j * N + i) * 4;
        img.data[idx] = r; img.data[idx + 1] = g; img.data[idx + 2] = b; img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }, [world]);

  useEffect(() => {
    const draw = () => {
      const cv = canvasRef.current;
      if (!cv) return;
      const ctx = cv.getContext('2d')!;
      ctx.clearRect(0, 0, SIZE * 2, SIZE * 2);
      ctx.save();
      ctx.scale(2, 2);
      ctx.beginPath(); ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 2, 0, Math.PI * 2); ctx.clip();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(terrainCanvas, 0, 0, SIZE, SIZE);
      // POI markers
      const poi = (x: number, z: number, color: string, r = 3.2) => {
        const p = toMap(x, z);
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1; ctx.stroke();
      };
      poi(VILLAGE.x, VILLAGE.z, '#ffb52e', 4);
      poi(LAKE.x, LAKE.z, '#7ec8ff', 3);
      poi(WATERFALL.x, WATERFALL.z + 14, '#a5f3fc', 3);
      poi(HAMLET.x, HAMLET.z, '#ffb52e', 3.4);
      poi(122, 118, '#ffd98a', 3);
      // uncollected crystals
      const collected = useGameStore.getState().collected;
      for (const it of world.interactables) {
        if (it.kind === 'pickup' && !collected.includes(it.id)) poi(it.x, it.z, '#67e8f9', 1.7);
      }
      // NPCs
      ctx.fillStyle = '#f9a8d4';
      LIVE.npcPositions.forEach((p) => {
        const mp = toMap(p.x, p.z);
        ctx.beginPath(); ctx.arc(mp.x, mp.y, 1.8, 0, Math.PI * 2); ctx.fill();
      });
      // player arrow (map is north-up: -Z is up)
      const pp = toMap(LIVE.playerPos.x, LIVE.playerPos.z);
      const fx = -Math.sin(LIVE.camYaw), fz = -Math.cos(LIVE.camYaw);
      const ang = Math.atan2(fz, fx);
      ctx.save();
      ctx.translate(pp.x, pp.y);
      ctx.rotate(ang);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(7, 0); ctx.lineTo(-4.5, -4.2); ctx.lineTo(-2.2, 0); ctx.lineTo(-4.5, 4.2); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
      ctx.restore();
      // ring + north
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 2, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 3;
      ctx.fillText('N', SIZE / 2, 15);
      ctx.shadowBlur = 0;
    };
    draw();
    const id = window.setInterval(draw, 200);
    return () => window.clearInterval(id);
  }, [terrainCanvas, world]);

  return (
    <canvas
      ref={canvasRef}
      width={SIZE * 2}
      height={SIZE * 2}
      style={{ width: SIZE, height: SIZE }}
      className="rounded-full shadow-[0_10px_30px_rgba(0,0,0,0.45)] ring-1 ring-white/40"
    />
  );
}
