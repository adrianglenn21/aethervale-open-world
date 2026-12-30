import { Perlin, mulberry32, clamp, lerp, smoothstep, distToSegment } from '../../utils/noise';
import type { WorldData, BuildingSpec, CharacterSpec, NPCSpec, Vec2, Interactable, VehicleSpec } from '../../types/game';

export const WORLD_SIZE = 560;
export const WATER_Y = 1.05;
export const LAKE: Vec2 = { x: -15, z: -95 };
export const POND: Vec2 = { x: 108, z: -60 };
export const VILLAGE: Vec2 = { x: 24, z: 48 };
export const HAMLET: Vec2 = { x: 112, z: 44 };
export const SPAWN: Vec2 = { x: 0, z: 152 };
export const WATERFALL: Vec2 = { x: -18, z: -150 };

const ROAD_PATHS: WorldData['roadPaths'] = [
  { kind: 'path', width: 5.5, points: [{ x: 0, z: 210 }, { x: 2, z: 160 }, { x: 8, z: 112 }, { x: 18, z: 74 }, { x: 22, z: 52 }] },
  { kind: 'road', width: 7.5, points: [{ x: 22, z: 50 }, { x: 14, z: 12 }, { x: 2, z: -26 }, { x: -8, z: -44 }, { x: -26, z: -52 }] },
  { kind: 'road', width: 7, points: [{ x: -150, z: -18 }, { x: -92, z: -34 }, { x: -40, z: -46 }, { x: 6, z: -40 }, { x: 58, z: -34 }, { x: 104, z: -52 }, { x: 140, z: -38 }] },
  { kind: 'trail', width: 4, points: [{ x: 22, z: 50 }, { x: 66, z: 40 }, { x: 104, z: 40 }, { x: 124, z: 48 }] },
  { kind: 'trail', width: 4.5, points: [{ x: -18, z: 48 }, { x: -52, z: 66 }, { x: -88, z: 78 }] },
  { kind: 'path', width: 3.5, points: [{ x: -34, z: -54 }, { x: -38, z: -96 }, { x: -30, z: -128 }, { x: -20, z: -138 }] },
];

function faceToward(from: Vec2, to: Vec2) { return Math.atan2(to.x - from.x, to.z - from.z); }

const WALL_PALETTES = [
  ['#e8dcc3', '#d9c8a3', '#6b4a2b', '#a34a32', '#8a8378'],
  ['#dfe8dd', '#c9d6c2', '#5d4630', '#7d5a40', '#96907f'],
  ['#f0e3c8', '#e2d0ab', '#7a5230', '#96502f', '#8d8676'],
  ['#e6ddcf', '#d3c4a8', '#4e3a26', '#5f6d5a', '#7e7a6e'],
  ['#efe6d4', '#ddd0b4', '#6e4525', '#8c3b2e', '#948d7a'],
];

function makeBuilding(rng: () => number, base: Partial<BuildingSpec> & { style: BuildingSpec['style']; x: number; z: number; rotY: number; name: string }): BuildingSpec {
  const pal = WALL_PALETTES[Math.floor(rng() * WALL_PALETTES.length)];
  const style = base.style;
  const floors = base.floors ?? (style === 'tower' ? 3 : style === 'barn' ? 1 : style === 'modern' ? 2 : rng() < 0.35 ? 2 : 1);
  const w = base.w ?? 6 + rng() * 3;
  const d = base.d ?? 5 + rng() * 2.5;
  return {
    id: base.id ?? style + '-' + Math.round(base.x) + '-' + Math.round(base.z),
    name: base.name, style, x: base.x, z: base.z, rotY: base.rotY, w, d, floors,
    floorH: base.floorH ?? 2.85,
    wall: base.wall ?? pal[0], wall2: base.wall2 ?? pal[1], trim: base.trim ?? pal[2],
    roof: base.roof ?? pal[3], stone: base.stone ?? pal[4],
    roofType: base.roofType ?? (style === 'modern' || style === 'adobe' ? 'flat' : style === 'tower' ? 'hip' : rng() < 0.3 ? 'steep' : 'gable'),
    roofH: base.roofH ?? (style === 'barn' ? 3.2 : 2.2 + rng() * 1.4),
    doorInteractive: base.doorInteractive ?? false,
    balcony: base.balcony ?? (floors >= 2 && rng() < 0.55),
    awning: base.awning ?? style === 'shop',
    chimney: base.chimney ?? style !== 'modern',
    shutters: base.shutters ?? (style === 'cottage' || style === 'farmhouse'),
    bigWindows: base.bigWindows ?? style === 'modern',
  };
}

const SKIN = ['#f2c9a0', '#e8b48a', '#c6885a', '#9c6642', '#6f4630', '#f6d7b8'];
const HAIR = ['#3a2415', '#6b4423', '#a5713d', '#d9b06a', '#20242c', '#8a8f98', '#7a2f22'];
const SHIRTS = ['#c94f38', '#3e7ca3', '#5d8a4a', '#d9a03c', '#7a5fa0', '#4a6b6f', '#b8577a', '#e0d6bd', '#46536b', '#8a4a2b'];
const PANTS = ['#5a4632', '#35485e', '#6b5a44', '#2f3a30', '#7a6248', '#4a3f35'];

function makeCharacter(rng: () => number, id: string, name: string, role: string, opts: { child?: boolean; accessory?: CharacterSpec['accessory'] } = {}): CharacterSpec {
  const hairs: CharacterSpec['hair'][] = ['cap', 'bun', 'long', 'ponytail', 'mohawk', 'bald'];
  return {
    id, name, role,
    skin: SKIN[Math.floor(rng() * SKIN.length)],
    hairColor: HAIR[Math.floor(rng() * HAIR.length)],
    hair: hairs[Math.floor(rng() * hairs.length)],
    shirt: SHIRTS[Math.floor(rng() * SHIRTS.length)],
    pants: PANTS[Math.floor(rng() * PANTS.length)],
    shoes: '#4a3320',
    accessory: opts.accessory ?? (rng() < 0.3 ? 'scarf' : rng() < 0.2 ? 'satchel' : 'none'),
    accessoryColor: SHIRTS[Math.floor(rng() * SHIRTS.length)],
    scale: opts.child ? 0.68 + rng() * 0.08 : 0.94 + rng() * 0.1,
    build: 0.88 + rng() * 0.3,
  };
}

export function generateWorld(seed: number): WorldData {
  const perlin = new Perlin(seed);
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const ox = rng() * 100 - 50, oz = rng() * 100 - 50;

  const roadDistAt = (x: number, z: number) => {
    let best = 1e9;
    for (const path of ROAD_PATHS) {
      for (let i = 0; i < path.points.length - 1; i++) {
        const a = path.points[i], b = path.points[i + 1];
        best = Math.min(best, distToSegment(x, z, a.x, a.z, b.x, b.z));
      }
      // plaza counts as road
      best = Math.min(best, Math.max(0, Math.hypot(x - VILLAGE.x, z - VILLAGE.z) - 11));
    }
    return best;
  };

  const moistureAt = (x: number, z: number) => {
    let m = perlin.fbm((x + ox) * 0.008 + 40, (z + oz) * 0.008 - 25, 3) * 0.5 + 0.5;
    const lakeWet = 1 - smoothstep(20, 95, Math.hypot(x - LAKE.x, z - LAKE.z));
    m = clamp(m + lakeWet * 0.35, 0, 1);
    // dry south-east desert basin
    const desert = smoothstep(70, 140, x) * smoothstep(80, 150, z);
    m = clamp(m - desert * 0.55, 0, 1);
    return m;
  };

  const heightAt = (x: number, z: number): number => {
    const rd = roadDistAt(x, z);
    let h = perlin.fbm(x * 0.013 + ox, z * 0.013 + oz, 4) * 6.5;
    h += perlin.fbm(x * 0.045 - 9, z * 0.045 + 3, 3) * (1.3 * (0.3 + 0.7 * smoothstep(3, 13, rd)));

    // mountain ring enclosing the valley
    const dc = Math.hypot(x * 0.92, z * 1.02);
    const ring = smoothstep(128, 258, dc);
    const peaks = Math.pow(Math.max(0, perlin.fbm(x * 0.009 + 7, z * 0.009 - 3, 3)), 1.4) * 52;
    h += ring * (13 + peaks + perlin.fbm(x * 0.03, z * 0.03 + 11, 2) * 7);
    // extra northern ridge (the backdrop in the reference vista)
    const north = smoothstep(105, 230, -z);
    h += north * (8 + Math.pow(Math.max(0, perlin.fbm(x * 0.011 - 4, z * 0.011 + 8, 3)), 1.3) * 34);

    // waterfall plateau behind the lake — a raised shoulder with a steep south face
    const pd = Math.hypot(x - WATERFALL.x, z - (WATERFALL.z - 26));
    const plateau = 1 - smoothstep(48, 105, pd);
    h = lerp(h, 15.5 + perlin.fbm(x * 0.04, z * 0.04, 2) * 1.6, plateau * 0.85);
    // sharpen the cliff face: blend by z band north of the lake
    const cliffBand = smoothstep(-128, -148, z) * (1 - smoothstep(38, 60, Math.abs(x - WATERFALL.x)));
    h = lerp(h, Math.max(h, 13.5), cliffBand * 0.75);

    // lake basin
    const ld = Math.hypot(x - LAKE.x, z - LAKE.z);
    const lakeMask = 1 - smoothstep(26, 66, ld);
    h = lerp(h, -2.6 + perlin.fbm(x * 0.035 + 5, z * 0.035, 2) * 0.5, lakeMask * 0.97);

    // east pond
    const pOd = Math.hypot(x - POND.x, z - POND.z);
    const pondMask = 1 - smoothstep(9, 30, pOd);
    h = lerp(h, 0.15, pondMask * 0.95);

    // village + hamlet flattening
    const vd = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
    h = lerp(h, 3.1 + perlin.fbm(x * 0.06, z * 0.06, 2) * 0.3, (1 - smoothstep(26, 78, vd)) * 0.93);
    const hd = Math.hypot(x - HAMLET.x, z - HAMLET.z);
    h = lerp(h, 3.5 + perlin.fbm(x * 0.06 + 3, z * 0.06, 2) * 0.35, (1 - smoothstep(20, 58, hd)) * 0.9);

    // desert basin gentle floor
    const desert = smoothstep(75, 145, x) * smoothstep(85, 155, z);
    h = lerp(h, 3.4 + perlin.fbm(x * 0.02, z * 0.02, 2) * 1.4, desert * 0.7);

    // spawn clearing on the trail
    const sd = Math.hypot(x - SPAWN.x, z - SPAWN.z);
    h = lerp(h, 3.1, (1 - smoothstep(8, 30, sd)) * 0.85);
    return h;
  };

  const slopeAt = (x: number, z: number) => {
    const e = 1.6;
    const dx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e);
    const dz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
    return Math.hypot(dx, dz);
  };

  // ---------- buildings ----------
  const buildings: BuildingSpec[] = [
    makeBuilding(rng, { id: 'lodge', style: 'lodge', name: 'Willow Lodge', x: -4, z: 36, rotY: faceToward({ x: -4, z: 36 }, VILLAGE) + 0.5, w: 9, d: 7, floors: 2, roofType: 'steep', roofH: 3.1, doorInteractive: true, balcony: true, wall: '#e9dcbf', roof: '#9c4a30' }),
    makeBuilding(rng, { id: 'shop', style: 'shop', name: 'Bramble & Pine General Store', x: 27, z: 68, rotY: Math.PI + 0.08, w: 8.5, d: 6.5, floors: 2, doorInteractive: true, awning: true, wall: '#dfe6d2', roof: '#5d7052' }),
    makeBuilding(rng, { id: 'cottage-nw', style: 'cottage', name: 'Fern Cottage', x: 1, z: 21, rotY: faceToward({ x: 1, z: 21 }, VILLAGE), w: 6.5, d: 5.5, floors: 1, wall: '#f0e2c4' }),
    makeBuilding(rng, { id: 'cottage-ne', style: 'cottage', name: 'Juniper Cottage', x: 49, z: 22, rotY: faceToward({ x: 49, z: 22 }, VILLAGE), w: 7, d: 5.5, floors: 2, balcony: true, wall: '#e8dcc3' }),
    makeBuilding(rng, { id: 'tower', style: 'tower', name: 'Highwatch Tower House', x: 54, z: 52, rotY: faceToward({ x: 54, z: 52 }, VILLAGE), w: 6, d: 6, floors: 3, roofType: 'hip', roofH: 2.8, wall: '#e3d7bd', stone: '#8d8676' }),
    makeBuilding(rng, { id: 'barn', style: 'barn', name: 'Old Red Barn', x: -16, z: 64, rotY: faceToward({ x: -16, z: 64 }, VILLAGE) + 0.4, w: 10, d: 7, floors: 1, roofH: 3.4, wall: '#a8402f', wall2: '#8e3526', trim: '#f0e2cc', roof: '#6e5a44' }),
    makeBuilding(rng, { id: 'cottage-se', style: 'cottage', name: 'Maple cottage', x: 46, z: 70, rotY: faceToward({ x: 46, z: 70 }, VILLAGE), w: 6.5, d: 5, floors: 1, wall: '#eee0c8' }),
    makeBuilding(rng, { id: 'modern', style: 'modern', name: 'Glasshouse Modern', x: 64, z: 36, rotY: faceToward({ x: 64, z: 36 }, VILLAGE), w: 9, d: 6.5, floors: 2, wall: '#eef0ea', trim: '#3c4650', roof: '#454f58', bigWindows: true }),
    makeBuilding(rng, { id: 'boathouse', style: 'boathouse', name: 'Lakeside Boathouse', x: -34, z: -26, rotY: faceToward({ x: -34, z: -26 }, LAKE), w: 7.5, d: 5.5, floors: 1, doorInteractive: true, wall: '#cdbb98', roof: '#7a5a3c' }),
    makeBuilding(rng, { id: 'lookout', style: 'cottage', name: 'Lookout Cottage', x: 30, z: -28, rotY: faceToward({ x: 30, z: -28 }, LAKE) + 0.3, w: 6.5, d: 5.5, floors: 2, balcony: true, wall: '#e7dcc0' }),
    makeBuilding(rng, { id: 'farmhouse', style: 'farmhouse', name: 'Eastfield Farmhouse', x: 103, z: 32, rotY: faceToward({ x: 103, z: 32 }, HAMLET), w: 8.5, d: 6.5, floors: 2, wall: '#e9dcbf' }),
    makeBuilding(rng, { id: 'hamlet-cottage', style: 'cottage', name: 'Poppy Cottage', x: 125, z: 53, rotY: faceToward({ x: 125, z: 53 }, HAMLET), w: 6.5, d: 5.5, floors: 1, wall: '#efe3cb' }),
    makeBuilding(rng, { id: 'workshop', style: 'workshop', name: 'Emberforge Workshop', x: 114, z: 64, rotY: faceToward({ x: 114, z: 64 }, HAMLET) + 0.2, w: 8, d: 6, floors: 1, roofType: 'gable', wall: '#cfc4ae', stone: '#7e7768' }),
    makeBuilding(rng, { id: 'forest-cabin', style: 'cottage', name: 'Hermit\'s Cabin', x: -96, z: -62, rotY: faceToward({ x: -96, z: -62 }, { x: -92, z: -34 }), w: 6, d: 5, floors: 1, wall: '#d8c9a8', roof: '#6e5638' }),
    makeBuilding(rng, { id: 'adobe', style: 'adobe', name: 'Oasis Adobe', x: 122, z: 118, rotY: -0.7, w: 7.5, d: 6, floors: 1, wall: '#dbb285', wall2: '#cfa476', trim: '#8a5a34', roof: '#b98a58', roofType: 'flat' }),
  ];

  const nearBuilding = (x: number, z: number, pad = 3) =>
    buildings.some((b) => Math.hypot(x - b.x, z - b.z) < Math.max(b.w, b.d) * 0.72 + pad);

  // ---------- vegetation & scatter ----------
  const trees: WorldData['trees'] = [];
  let guard = 0;
  while (trees.length < 720 && guard++ < 9000) {
    const x = (rng() * 2 - 1) * 258, z = (rng() * 2 - 1) * 258;
    const h = heightAt(x, z);
    const m = moistureAt(x, z);
    let density = 0.10;
    if (m > 0.45 && h > 2 && h < 20) density = 0.95;          // lush forest
    else if (h > 14 && h < 30) density = 0.4;                  // montane pine
    else if (h > 2 && h < 14) density = 0.35;                  // grassland copses
    const desert = smoothstep(75, 145, x) * smoothstep(85, 155, z);
    if (desert > 0.4) density *= 0.06;
    if (rng() > density) continue;
    if (h < 1.8 || h > 30) continue;
    if (slopeAt(x, z) > 1.15) continue;
    if (roadDistAt(x, z) < 7.5) continue;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < 44) continue;
    if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 26) continue;
    if (Math.hypot(x - HAMLET.x, z - HAMLET.z) < 18) continue;
    if (nearBuilding(x, z)) continue;
    const pine = h > 13 || (m > 0.4 && rng() < 0.4) || z < -90;
    trees.push({
      x, y: h, z, type: pine ? 'pine' : 'broad',
      scale: (pine ? 0.95 : 0.8) + rng() * 0.85,
      rot: rng() * Math.PI * 2, tint: rng(),
      chunkX: Math.floor((x + WORLD_SIZE / 2) / 70), chunkZ: Math.floor((z + WORLD_SIZE / 2) / 70),
    });
  }
  // hero trees framing the spawn vista + village shade trees
  const heroSpots: [number, number, 'pine' | 'broad', number][] = [
    [-13, 140, 'broad', 1.7], [16, 146, 'broad', 1.55], [-9, 96, 'pine', 1.5], [15, 88, 'broad', 1.4],
    [-16, 70, 'broad', 1.5], [38, 62, 'broad', 1.35], [4, -6, 'pine', 1.4], [-24, -18, 'broad', 1.45], [-44, -44, 'pine', 1.5],
  ];
  for (const [x, z, type, s] of heroSpots) {
    trees.push({ x, y: heightAt(x, z), z, type, scale: s, rot: rng() * 6.28, tint: rng(), chunkX: Math.floor((x + 280) / 70), chunkZ: Math.floor((z + 280) / 70) });
  }

  const rocks: WorldData['rocks'] = [];
  guard = 0;
  while (rocks.length < 480 && guard++ < 7000) {
    const x = (rng() * 2 - 1) * 258, z = (rng() * 2 - 1) * 258;
    const h = heightAt(x, z);
    if (h < 1.15) continue;
    const rocky = h > 14 || slopeAt(x, z) > 0.55;
    if (!rocky && rng() > 0.18) continue;
    if (roadDistAt(x, z) < 5 || nearBuilding(x, z, 1)) continue;
    if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 18) continue;
    const big = rng() < 0.12;
    rocks.push({ x, y: h, z, scale: big ? 2.2 + rng() * 2.6 : 0.5 + rng() * 1.4, rot: rng() * 6.28, squash: 0.55 + rng() * 0.4, tint: rng() });
  }
  // waterfall talus + lakeshore boulders
  for (let i = 0; i < 16; i++) {
    const x = WATERFALL.x + (rng() - 0.5) * 26, z = WATERFALL.z + 4 + rng() * 16;
    rocks.push({ x, y: heightAt(x, z), z, scale: 1 + rng() * 2.6, rot: rng() * 6.28, squash: 0.7, tint: rng() });
  }

  const grass: WorldData['grass'] = [];
  guard = 0;
  const GRASS_COLORS = ['#6fa84e', '#5d9c46', '#82b95c', '#4e8a3e', '#a9b469', '#8fae52'];
  while (grass.length < 8500 && guard++ < 26000) {
    const x = (rng() * 2 - 1) * 250, z = (rng() * 2 - 1) * 250;
    const h = heightAt(x, z);
    if (h < 1.55 || h > 24) continue;
    if (slopeAt(x, z) > 0.85) continue;
    if (roadDistAt(x, z) < 3.4) continue;
    grass.push({ x, y: h - 0.05, z, scale: 0.7 + rng() * 1.1, rot: rng() * 6.28, color: GRASS_COLORS[Math.floor(rng() * GRASS_COLORS.length)] });
  }

  const flowers: WorldData['flowers'] = [];
  const FLOWER_COLORS = ['#ff7eb0', '#ffd24d', '#b48ce8', '#ffffff', '#ff8a5c', '#7ec8ff'];
  guard = 0;
  while (flowers.length < 1300 && guard++ < 9000) {
    const x = (rng() * 2 - 1) * 240, z = (rng() * 2 - 1) * 240;
    const h = heightAt(x, z);
    if (h < 1.7 || h > 18 || moistureAt(x, z) < 0.3) continue;
    if (roadDistAt(x, z) < 3) continue;
    flowers.push({ x, y: h, z, scale: 0.7 + rng() * 0.9, rot: rng() * 6.28, color: FLOWER_COLORS[Math.floor(rng() * FLOWER_COLORS.length)] });
  }

  const mushrooms: WorldData['mushrooms'] = [];
  for (const t of trees) {
    if (mushrooms.length >= 130) break;
    if (t.type !== 'broad' || rng() > 0.3) continue;
    const x = t.x + (rng() - 0.5) * 4, z = t.z + (rng() - 0.5) * 4;
    mushrooms.push({ x, y: heightAt(x, z), z, scale: 0.6 + rng() * 1.3, rot: rng() * 6.28, color: rng() < 0.5 ? '#e8643c' : '#3c9dc9' });
  }

  const cacti: WorldData['cacti'] = [];
  guard = 0;
  while (cacti.length < 30 && guard++ < 3000) {
    const x = 80 + rng() * 150, z = 90 + rng() * 150;
    const h = heightAt(x, z);
    if (h < 2 || roadDistAt(x, z) < 6) continue;
    cacti.push({ x, y: h, z, scale: 0.8 + rng() * 1.1, rot: rng() * 6.28, color: '#4d8a4f' });
  }

  // ---------- village props ----------
  const lamps: Vec2[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    lamps.push({ x: VILLAGE.x + Math.cos(a) * 13, z: VILLAGE.z + Math.sin(a) * 13 });
  }
  lamps.push({ x: 8, z: 112 }, { x: 2, z: -24 }, { x: -8, z: -42 }, { x: 112, z: 44 }, { x: -30, z: -30 });
  for (const l of lamps) l.z = l.z; // y resolved at render time

  const fences: WorldData['fences'] = [];
  const fenceLine = (pts: Vec2[]) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const n = Math.max(1, Math.round(len / 2.6));
      for (let j = 0; j < n; j++) {
        const t = j / n;
        fences.push({ x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), rot: Math.atan2(b.x - a.x, b.z - a.z), len: len / n });
      }
    }
  };
  fenceLine([{ x: -34, z: 76 }, { x: -16, z: 82 }, { x: 2, z: 78 }, { x: 6, z: 90 }]);       // barn paddock
  fenceLine([{ x: 92, z: 22 }, { x: 112, z: 24 }, { x: 130, z: 30 }]);                          // east field
  fenceLine([{ x: -40, z: 20 }, { x: -38, z: 2 }, { x: -44, z: -16 }]);                        // west lane

  const crates: WorldData['crates'] = [];
  const barrels: Vec2[] = [];
  for (const b of buildings) {
    const n = 1 + Math.floor(rng() * 3);
    for (let i = 0; i < n; i++) {
      const a = b.rotY + (rng() - 0.5) * 2 + Math.PI / 2;
      const r = Math.max(b.w, b.d) * 0.62 + 0.8 + rng();
      const x = b.x + Math.sin(a) * r, z = b.z + Math.cos(a) * r;
      if (rng() < 0.6) crates.push({ x, z, rot: rng() * 3, s: 0.7 + rng() * 0.5 });
      else barrels.push({ x, z });
    }
  }

  const stalls = [
    { x: 16, z: 56, rot: 0.5, color: '#c94f38' },
    { x: 32, z: 41, rot: -1.2, color: '#3e7ca3' },
    { x: 33, z: 55, rot: 2.6, color: '#d9a03c' },
  ];

  // ---------- NPCs ----------

  const npcDefs: [CharacterSpec, Vec2, number, string[]][] = [
    [makeCharacter(rng, 'npc-innkeeper', 'Maren Willow', 'Innkeeper of Willow Lodge', { accessory: 'scarf' }), { x: 6, z: 44 }, 9,
      ['Welcome to Willow Lodge, traveler! The falls have been running strong since spring.', 'Mind the trail north — the cliffs by the lake are steep, but the view is worth it.', 'If you find any sun-crystals out in the wilds, bring them by. They hum near old magic.']],
    [makeCharacter(rng, 'npc-elder', 'Elder Bran', 'Village elder'), { x: 24, z: 48 }, 13,
      ['Fifty years I\'ve watched this valley, and it still surprises me.', 'The road east leads to Eastfield. Kind folk, proud farmers.', 'They say the waterfall sings on midsummer\'s eve. I\'ve heard it myself.']],
    [makeCharacter(rng, 'npc-fisher', 'Tomas Reel', 'Lake fisher'), { x: -26, z: -36 }, 10,
      ['Caught three silverfin before breakfast. The lake provides.', 'Careful wading — the drop-off near the falls is deep.', 'That old chest by the waterfall? Been there longer than the village, they say.']],
    [makeCharacter(rng, 'npc-farmer', 'June Barley', 'Barn keeper'), { x: -12, z: 70 }, 12,
      ['Mind the fence — the paddock rails are new this season.', 'Rain\'s coming when the clouds hang low over the peaks. Mark my words.', 'Our wheat feeds half the valley. The other half feeds on gossip.']],
    [makeCharacter(rng, 'npc-child', 'Pip', 'Village youngster', { child: true }), { x: 30, z: 52 }, 12,
      ['I saw a sun-crystal sparkling by the big rocks! Follow the path north!', 'When I grow up I\'m going to climb ALL the mountains. Even the snowy one!', 'Tag, you\'re it! ...No? Okay. But I\'m still faster than you. Probably.']],
    [makeCharacter(rng, 'npc-traveler', 'Sable Quinn', 'Road traveler', { accessory: 'hat' }), { x: -58, z: -38 }, 16,
      ['The west road runs all the way to a hermit\'s cabin in the pines. Quiet sort.', 'Desert to the south-east has an oasis — mind your water, friend.', 'Lovely valley. Reminds me why I never stay in the cities.']],
    [makeCharacter(rng, 'npc-smith', 'Garrick Ember', 'Emberforge smith'), { x: 116, z: 50 }, 9,
      ['Forge\'s hot from dawn. Eastfield tools are the best this side of the peaks.', 'Found a strange crystal past the north pass. Hot to the touch.', 'You\'ve got a traveler\'s walk. Feet pointing somewhere new.']],
  ];
  const npcs: NPCSpec[] = npcDefs.map(([character, home, wanderRadius, lines]) => ({ character, home, wanderRadius, lines }));

  // ---------- vehicles ----------
  const vehicles: VehicleSpec[] = [
    { id: 'car-red', x: 34, z: 58, rotY: 0.35, color: '#b23a2e', kind: 'car', label: 'Parked hatchback' },
    { id: 'car-blue', x: 15, z: 30, rotY: -0.5, color: '#2e5f8a', kind: 'car', label: 'Parked wagon' },
    { id: 'pickup', x: -8, z: 58, rotY: 1.15, color: '#c9862e', kind: 'pickup', label: 'Farm pickup' },
    { id: 'cart-parked', x: 108, z: 38, rotY: 0.9, color: '#8a6a42', kind: 'cart', label: 'Hand cart' },
  ];

  // ---------- interactables ----------
  const interactables: Interactable[] = [
    { id: 'sign-spawn', kind: 'sign', x: 3.5, z: 138, label: 'Read trail sign', title: 'Valley Trail', text: 'North: Aethervale Village · Eastfield · Lakeside. The falls trail branches west from the lake shore. Watch for sun-crystals!' },
    { id: 'sign-plaza', kind: 'sign', x: 27, z: 52, label: 'Read signpost', title: 'Aethervale Village', text: 'Willow Lodge & General Store on the plaza. Boathouse west across the lake road. Eastfield and the forge beyond the east trail.' },
    { id: 'sign-lake', kind: 'sign', x: -10, z: -40, label: 'Read lake sign', title: 'Silvermere Lake', text: 'Mind the deep water near the falls. The waterfall viewpoint is a short hike up the west-shore trail.' },
    { id: 'sign-falls', kind: 'sign', x: -27, z: -124, label: 'Read falls sign', title: 'Silvermere Falls', text: 'The old chest below the falls belonged to the first valley settlement. Its key was lost generations ago — or so they say.' },
    { id: 'sign-east', kind: 'sign', x: 104, z: 42, label: 'Read Eastfield sign', title: 'Eastfield', text: 'Farmhouse, Poppy Cottage and Emberforge Workshop. The south-east road leads to the oasis — take water.' },
    { id: 'well', kind: 'well', x: 21, z: 42, label: 'Look into the well', title: 'Old Village Well', text: 'Clear, cold water and a faint echo. Someone long ago carved a sun into the stone rim. Coins glint below — wishes, probably.' },
    { id: 'village-fire', kind: 'campfire', x: VILLAGE.x + 4, z: VILLAGE.z + 2, label: 'Toggle bonfire' },
    { id: 'lake-fire', kind: 'campfire', x: -16, z: -31, label: 'Toggle campfire' },
    { id: 'chest-falls', kind: 'chest', x: -25, z: -136, label: 'Open old chest', title: 'Sunken Chest', text: 'Third time lucky — it opens! Inside: a handful of warm sun-crystals and a compass that points to wonder.' },
  ];
  for (const b of buildings) {
    if (b.doorInteractive) {
      const fx = Math.sin(b.rotY), fz = Math.cos(b.rotY);
      interactables.push({
        id: 'door-' + b.id, kind: 'door', buildingId: b.id,
        x: b.x + fx * (b.d / 2 + 0.7), z: b.z + fz * (b.d / 2 + 0.7),
        label: 'Open ' + b.name + ' door', title: b.name,
      });
    }
  }
  for (const v of vehicles) {
    interactables.push({ id: 'vehicle-' + v.id, kind: 'vehicle', x: v.x, z: v.z, label: 'Inspect ' + v.label, title: v.label, text: 'A sturdy little machine, polished by regular care. The tank is dry — driving will come in a later season of the valley.' });
  }
  // sun-crystal pickups at landmarks
  const crystalSpots: [number, number, string][] = [
    [-24, -133, '#ffd24d'], [-44, -52, '#7ec8ff'], [30, -34, '#ff7eb0'], [66, -96, '#b48ce8'],
    [122, 114, '#ffd24d'], [-92, -58, '#7ec8ff'], [120, 44, '#ff7eb0'], [-90, 70, '#b48ce8'],
    [12, 108, '#ffd24d'], [-140, -20, '#7ec8ff'], [48, 22, '#ff7eb0'], [-20, -120, '#b48ce8'],
    [150, -70, '#ffd24d'], [80, 130, '#ff7eb0'],
  ];
  crystalSpots.forEach(([x, z, color], i) => {
    interactables.push({ id: 'crystal-' + i, kind: 'pickup', x, z, label: 'Collect sun-crystal', color, title: 'Sun-crystal found!' });
  });

  // ---------- colliders ----------
  const colliders: WorldData['colliders'] = [];
  for (const b of buildings) colliders.push({ x: b.x, z: b.z, r: Math.max(b.w, b.d) * 0.62 + 0.35 });
  for (const t of trees) if (t.scale > 1.15) colliders.push({ x: t.x, z: t.z, r: 0.5 * t.scale });
  for (const r of rocks) if (r.scale > 1.3) colliders.push({ x: r.x, z: r.z, r: r.scale * 0.85 });
  for (const l of lamps) colliders.push({ x: l.x, z: l.z, r: 0.4 });
  for (const c of crates) colliders.push({ x: c.x, z: c.z, r: 0.75 });
  for (const c of cacti) colliders.push({ x: c.x, z: c.z, r: 0.5 });
  colliders.push({ x: 21, z: 42, r: 1.5 });                       // well
  colliders.push({ x: VILLAGE.x + 4, z: VILLAGE.z + 2, r: 1.3 }); // bonfire
  colliders.push({ x: -16, z: -31, r: 1.1 });                     // lake campfire
  colliders.push({ x: -25, z: -136, r: 1.0 });                    // chest
  for (const s of stalls) colliders.push({ x: s.x, z: s.z, r: 1.9 });
  for (const v of vehicles) colliders.push({ x: v.x, z: v.z, r: 2.0 });

  return {
    seed, heightAt, moistureAt, slopeAt, roadDistAt,
    buildings, npcs, trees, rocks, grass, flowers, mushrooms, cacti,
    lamps, crates, barrels, fences, stalls, interactables, vehicles, colliders,
    roadPaths: ROAD_PATHS,
    trafficPath: ROAD_PATHS[2].points,
    spawn: SPAWN, village: VILLAGE, lake: LAKE, pond: POND, waterfall: WATERFALL, plaza: VILLAGE,
  };
}

export const playerSpec: CharacterSpec = {
  id: 'player', name: 'Rowan', role: 'Traveler', skin: '#eebd94', hairColor: '#17120f', hair: 'bun',
  shirt: '#e9e1cf', pants: '#3a352f', shoes: '#5a4030', accessory: 'satchel', accessoryColor: '#7a5c38',
  scale: 1, build: 0.94,
};
