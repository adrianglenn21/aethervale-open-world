import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { WorldData, TreeInstance, Interactable } from '../../types/game';
import BuildingMesh from '../../systems/buildings/BuildingMesh';
import VehicleMesh from '../../systems/vehicles/VehicleMesh';
import { WORLD_SIZE, WATER_Y, LAKE, VILLAGE, WATERFALL } from '../../systems/world/WorldGenerator';
import { detailTexture, roadTexture, plankTexture, stoneTexture, stripedTexture, signTexture, wrapText, grassBladeTexture } from '../../utils/textures';
import { LIVE, useGameStore } from '../../stores/gameStore';

const dummy = new THREE.Object3D();
const tmpColor = new THREE.Color();

function discGeometry(world: WorldData, cx: number, cz: number, r: number, yOff: number) {
  const rings = 9, sectors = 40;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  pos.push(cx, world.heightAt(cx, cz) + yOff, cz); uv.push(0.5, 0.5);
  for (let ring = 1; ring <= rings; ring++) {
    const rr = (ring / rings) * r;
    for (let s = 0; s < sectors; s++) {
      const a = (s / sectors) * Math.PI * 2;
      const x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
      pos.push(x, world.heightAt(x, z) + yOff, z);
      uv.push(0.5 + Math.cos(a) * rr / (r * 2), 0.5 + Math.sin(a) * rr / (r * 2));
    }
  }
  for (let s = 0; s < sectors; s++) {
    const a = 1 + s, b = 1 + ((s + 1) % sectors);
    idx.push(0, b, a);
  }
  for (let ring = 0; ring < rings - 1; ring++) {
    const inner = 1 + ring * sectors, outer = 1 + (ring + 1) * sectors;
    for (let s = 0; s < sectors; s++) {
      const s2 = (s + 1) % sectors;
      idx.push(inner + s, outer + s, inner + s2, inner + s2, outer + s, outer + s2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function roadGeometry(world: WorldData, points: { x: number; z: number }[], width: number) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p.x, 0, p.z)), false, 'catmullrom', 0.35);
  const N = Math.max(40, Math.round(curve.getLength() / 2.2));
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let dist = 0; let prev: THREE.Vector3 | null = null;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const p = curve.getPoint(t);
    if (prev) dist += p.distanceTo(prev);
    prev = p.clone();
    const tan = curve.getTangent(t);
    const nx = -tan.z, nz = tan.x;
    const y = world.heightAt(p.x, p.z) + 0.17;
    pos.push(p.x + nx * width / 2, y, p.z + nz * width / 2, p.x - nx * width / 2, y, p.z - nz * width / 2);
    uv.push(0, dist / 5, 1, dist / 5);
    if (i > 0) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/* ---------------- terrain ---------------- */
function Terrain({ world }: { world: WorldData }) {
  const geo = useMemo(() => {
    const SEG = 156;
    const g = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SEG, SEG);
    g.rotateX(-Math.PI / 2);
    const posAttr = g.getAttribute('position');
    const count = posAttr.count;
    const heights = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const x = posAttr.getX(i), z = posAttr.getZ(i);
      const h = world.heightAt(x, z);
      heights[i] = h;
      posAttr.setY(i, h);
    }
    const colors = new Float32Array(count * 3);
    const cGrass = new THREE.Color('#5da34a'), cLush = new THREE.Color('#4b8f3e'), cDry = new THREE.Color('#a9ae67');
    const cSand = new THREE.Color('#decfa0'), cBed = new THREE.Color('#8f7f57'), cRock = new THREE.Color('#8b8578');
    const cRockDark = new THREE.Color('#6e6a60'), cSnow = new THREE.Color('#f2f5f7'), cDirt = new THREE.Color('#b59a72');
    const cDesert = new THREE.Color('#cdb078');
    const step = WORLD_SIZE / SEG;
    const col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const x = posAttr.getX(i), z = posAttr.getZ(i), h = heights[i];
      const gx = (heights[Math.min(count - 1, i + 1)] - heights[Math.max(0, i - 1)]) / (2 * step);
      const gz = (heights[Math.min(count - 1, i + SEG + 1)] - heights[Math.max(0, i - SEG - 1)]) / (2 * step);
      const slope = Math.hypot(gx, gz);
      const m = world.moistureAt(x, z);
      col.copy(cDry).lerp(cGrass, THREE.MathUtils.clamp(m * 1.6, 0, 1)).lerp(cLush, THREE.MathUtils.clamp((m - 0.5) * 1.4, 0, 1));
      // patchiness (subtle)
      const patch = 0.97 + 0.05 * Math.sin(x * 0.35 + Math.sin(z * 0.3) * 2.1);
      col.multiplyScalar(patch);
      // desert basin
      const desert = THREE.MathUtils.smoothstep(x, 75, 150) * THREE.MathUtils.smoothstep(z, 85, 160);
      col.lerp(cDesert, desert * 0.75);
      // beach / lake bed — only near actual water bodies, not every low hollow
      const nearLake = Math.hypot(x - LAKE.x, z - LAKE.z) < 78;
      const nearPond = Math.hypot(x - 108, z + 60) < 30;
      if ((nearLake || nearPond) && h < WATER_Y + 0.9) col.lerp(cSand, THREE.MathUtils.clamp(1 - Math.abs(h - WATER_Y) / 1.1, 0, 1) * 0.9);
      if ((nearLake || nearPond) && h < WATER_Y) col.lerp(cBed, THREE.MathUtils.clamp((WATER_Y - h) / 2.2, 0, 1) * 0.75);
      // rock by slope + altitude
      const rockF = THREE.MathUtils.clamp((slope - 0.5) * 1.5, 0, 1) * 0.85 + THREE.MathUtils.clamp((h - 21) / 12, 0, 0.65);
      col.lerp(cRock, clamp01(rockF));
      col.lerp(cRockDark, THREE.MathUtils.clamp((slope - 1.05) * 1.8, 0, 1) * 0.7);
      // snow peaks (gentle slopes only)
      const snowF = THREE.MathUtils.smoothstep(h + Math.sin(x * 0.12) * 3 + Math.cos(z * 0.1) * 3, 36, 49) * (1 - THREE.MathUtils.clamp((slope - 0.45) * 2.4, 0, 1));
      col.lerp(cSnow, snowF);
      // dirt tint on roads / plaza
      const rd = world.roadDistAt(x, z);
      if (rd < 4.5) col.lerp(cDirt, (1 - rd / 4.5) * 0.5);
      colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, [world]);
  useEffect(() => () => geo.dispose(), [geo]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, map: detailTexture(), roughness: 1, metalness: 0 }), []);
  return <mesh geometry={geo} material={mat} receiveShadow />;
}
function clamp01(v: number) { return Math.max(0, Math.min(1, v)); }

/* ---------------- vegetation chunks (instanced, distance culled) ---------------- */
function ChunkTrees({ world }: { world: WorldData }) {
  const groupRefs = useRef<(THREE.Group | null)[]>([]);
  const chunkTimer = useRef(0);

  const chunkObjects = useMemo(() => {
    const byChunk = new Map<string, TreeInstance[]>();
    for (const t of world.trees) {
      const key = t.chunkX + ',' + t.chunkZ;
      if (!byChunk.has(key)) byChunk.set(key, []);
      byChunk.get(key)!.push(t);
    }
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.32, 1, 7); trunkGeo.translate(0, 0.5, 0);
    const coneGeo = new THREE.ConeGeometry(1, 1, 8); coneGeo.translate(0, 0.5, 0);
    const blobGeo = new THREE.IcosahedronGeometry(1, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ map: plankTexture('#6e4f30'), color: '#8a6a48', roughness: 1 });
    const pineMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true });
    const broadMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true });
    const out: { key: string; cx: number; cz: number; objects: THREE.Object3D[] }[] = [];
    const cPineA = new THREE.Color('#3d6e47'), cPineB = new THREE.Color('#568a52');
    const cBroadA = new THREE.Color('#5da34a'), cBroadB = new THREE.Color('#8abc5e'), cAutumn = new THREE.Color('#d99a3c');

    byChunk.forEach((trees, key) => {
      const pines = trees.filter((t) => t.type === 'pine');
      const broads = trees.filter((t) => t.type === 'broad');
      const objs: THREE.Object3D[] = [];
      if (trees.length) {
        const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
        trees.forEach((t, i) => {
          dummy.position.set(t.x, t.y - 0.15, t.z);
          dummy.rotation.set(0, t.rot, 0);
          const th = t.type === 'pine' ? 2.6 : 3.1;
          dummy.scale.set(t.scale, t.scale * th, t.scale);
          dummy.updateMatrix();
          trunks.setMatrixAt(i, dummy.matrix);
        });
        trunks.castShadow = true; trunks.receiveShadow = true;
        objs.push(trunks);
      }
      if (pines.length) {
        const cones = new THREE.InstancedMesh(coneGeo, pineMat, pines.length * 3);
        pines.forEach((t, i) => {
          tmpColor.copy(cPineA).lerp(cPineB, t.tint);
          for (let layer = 0; layer < 3; layer++) {
            const idx = i * 3 + layer;
            const r = (2.05 - layer * 0.5) * t.scale;
            dummy.position.set(t.x, t.y + (2.0 + layer * 1.35) * t.scale, t.z);
            dummy.rotation.set(0, t.rot + layer * 0.5, 0);
            dummy.scale.set(r, (3.0 - layer * 0.55) * t.scale, r);
            dummy.updateMatrix();
            cones.setMatrixAt(idx, dummy.matrix);
            cones.setColorAt(idx, tmpColor);
          }
        });
        cones.castShadow = true; cones.receiveShadow = true;
        if (cones.instanceColor) cones.instanceColor.needsUpdate = true;
        objs.push(cones);
      }
      if (broads.length) {
        const blobs = new THREE.InstancedMesh(blobGeo, broadMat, broads.length * 3);
        broads.forEach((t, i) => {
          tmpColor.copy(cBroadA).lerp(cBroadB, t.tint);
          if (t.tint > 0.93) tmpColor.copy(cAutumn);
          const sc = t.scale;
          const defs: [number, number, number, number, number, number][] = [
            [0, 3.9, 0, 2.0, 1.55, 2.0],
            [-1.15, 3.0, 0.35, 1.25, 1.0, 1.25],
            [1.1, 3.15, -0.3, 1.35, 1.05, 1.35],
          ];
          defs.forEach(([ox, oy, oz, sx, sy, sz], bi) => {
            const idx = i * 3 + bi;
            const cos = Math.cos(t.rot), sin = Math.sin(t.rot);
            dummy.position.set(t.x + (ox * cos - oz * sin) * sc, t.y + oy * sc, t.z + (ox * sin + oz * cos) * sc);
            dummy.rotation.set(bi * 0.7, t.rot + bi, 0);
            dummy.scale.set(sx * sc, sy * sc, sz * sc);
            dummy.updateMatrix();
            blobs.setMatrixAt(idx, dummy.matrix);
            blobs.setColorAt(idx, tmpColor);
          });
        });
        blobs.castShadow = true; blobs.receiveShadow = true;
        if (blobs.instanceColor) blobs.instanceColor.needsUpdate = true;
        objs.push(blobs);
      }
      const [cxk, czk] = key.split(',').map(Number);
      out.push({ key, cx: cxk * 70 - 245, cz: czk * 70 - 245, objects: objs });
    });
    return out;
  }, [world]);

  useEffect(() => {
    return () => { /* geometries shared across chunks; dispose not per-chunk */ };
  }, []);

  useFrame((_, dt) => {
    chunkTimer.current -= dt;
    if (chunkTimer.current > 0) return;
    chunkTimer.current = 0.6;
    const rd = useGameStore.getState().settings.renderDistance;
    const p = LIVE.playerPos;
    chunkObjects.forEach((c, i) => {
      const g = groupRefs.current[i];
      if (g) g.visible = Math.hypot(p.x - c.cx, p.z - c.cz) < rd + 70;
    });
  });

  return (
    <group>
      {chunkObjects.map((c, i) => (
        <group key={c.key} ref={(g) => { groupRefs.current[i] = g; }}>
          {c.objects.map((o, j) => <primitive key={j} object={o} />)}
        </group>
      ))}
    </group>
  );
}

function Scatter({ world }: { world: WorldData }) {
  const quality = useGameStore((s) => s.settings.quality);
  const stride = quality === 'high' ? 1 : quality === 'medium' ? 2 : 3;
  const grassData = useMemo(() => world.grass.filter((_, i) => i % stride === 0), [world, stride]);
  const flowerData = useMemo(() => world.flowers.filter((_, i) => i % stride === 0), [world, stride]);
  const grassMesh = useMemo(() => {
    // three crossed alpha-textured blade cards per tuft
    const posArr: number[] = [], uvArr: number[] = [], idxArr: number[] = [];
    const W = 0.42, H = 0.62;
    [0, Math.PI / 3, (2 * Math.PI) / 3].forEach((a, pi) => {
      const cos = Math.cos(a), sin = Math.sin(a);
      const base = pi * 4;
      const corners: [number, number, number, number][] = [[-W, 0, 0, 0], [W, 0, 1, 0], [W, H, 1, 1], [-W, H, 0, 1]];
      for (const [lx, ly, u, v] of corners) {
        posArr.push(lx * cos, ly, -lx * sin);
        uvArr.push(u, v);
      }
      idxArr.push(base, base + 1, base + 2, base, base + 2, base + 3);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
    geo.setIndex(idxArr);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, map: grassBladeTexture(), alphaTest: 0.38, side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = { value: 0 };
      mat.userData.shader = shader;
      shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vec4 ipos = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
        float swayPhase = ipos.x * 0.35 + ipos.z * 0.29;
        transformed.x += sin(uTime * 1.8 + swayPhase) * 0.22 * max(position.y, 0.0);
        transformed.z += cos(uTime * 1.35 + swayPhase * 1.3) * 0.13 * max(position.y, 0.0);
      `);
    };
    mat.customProgramCacheKey = () => 'grass-wind-v1';
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, grassData.length));
    grassData.forEach((g, i) => {
      dummy.position.set(g.x, g.y, g.z);
      dummy.rotation.set(0, g.rot, 0);
      dummy.scale.set(g.scale * 1.05, g.scale * (0.72 + (i % 5) * 0.1), g.scale * 1.05);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tmpColor.set(g.color));
    });
    mesh.receiveShadow = true;
    return mesh;
  }, [grassData]);

  const flowerHead = useMemo(() => {
    const geo = new THREE.IcosahedronGeometry(0.1, 0);
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 });
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, flowerData.length));
    flowerData.forEach((f, i) => {
      dummy.position.set(f.x, f.y + 0.34 * f.scale, f.z);
      dummy.rotation.set(0, f.rot, 0);
      dummy.scale.setScalar(f.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tmpColor.set(f.color));
    });
    return mesh;
  }, [flowerData]);

  const flowerStem = useMemo(() => {
    const geo = new THREE.CylinderGeometry(0.02, 0.03, 0.36, 5); geo.translate(0, 0.18, 0);
    const mat = new THREE.MeshStandardMaterial({ color: '#4e8a3e', roughness: 1 });
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, flowerData.length));
    flowerData.forEach((f, i) => {
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set((i % 7 - 3) * 0.03, f.rot, 0);
      dummy.scale.setScalar(f.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    return mesh;
  }, [flowerData]);

  const rockMesh = useMemo(() => {
    const geo = new THREE.DodecahedronGeometry(1, 0);
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true });
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, world.rocks.length));
    const a = new THREE.Color('#8d877b'), b = new THREE.Color('#6e6a60');
    world.rocks.forEach((r, i) => {
      dummy.position.set(r.x, r.y + r.scale * 0.18, r.z);
      dummy.rotation.set(r.rot * 0.7, r.rot, r.rot * 0.4);
      dummy.scale.set(r.scale, r.scale * r.squash, r.scale * (0.75 + (i % 4) * 0.12));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tmpColor.copy(a).lerp(b, r.tint));
    });
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }, [world]);

  const mushroom = useMemo(() => {
    const grp = new THREE.Group();
    const stemGeo = new THREE.CylinderGeometry(0.09, 0.13, 0.3, 8); stemGeo.translate(0, 0.15, 0);
    const capGeo = new THREE.SphereGeometry(0.3, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55); capGeo.translate(0, 0.28, 0);
    const stemMat = new THREE.MeshStandardMaterial({ color: '#f0e2c8', roughness: 0.9 });
    const capMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75 });
    const stems = new THREE.InstancedMesh(stemGeo, stemMat, Math.max(1, world.mushrooms.length));
    const caps = new THREE.InstancedMesh(capGeo, capMat, Math.max(1, world.mushrooms.length));
    world.mushrooms.forEach((m, i) => {
      dummy.position.set(m.x, m.y, m.z);
      dummy.rotation.set(0, m.rot, 0);
      dummy.scale.setScalar(m.scale);
      dummy.updateMatrix();
      stems.setMatrixAt(i, dummy.matrix);
      caps.setMatrixAt(i, dummy.matrix);
      caps.setColorAt(i, tmpColor.set(m.color));
    });
    stems.castShadow = caps.castShadow = true;
    grp.add(stems, caps);
    return grp;
  }, [world]);

  const cactusMesh = useMemo(() => {
    const grp = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: '#4d8a4f', roughness: 0.9 });
    const trunkGeo = new THREE.CapsuleGeometry(0.24, 1.5, 4, 10); trunkGeo.translate(0, 1.05, 0);
    const armVGeo = new THREE.CapsuleGeometry(0.13, 0.65, 4, 8); armVGeo.translate(0, 0.45, 0);
    const armHGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.55, 8);
    const n = Math.max(1, world.cacti.length);
    const trunks = new THREE.InstancedMesh(trunkGeo, mat, n);
    const armsV = new THREE.InstancedMesh(armVGeo, mat, n * 2);
    const armsH = new THREE.InstancedMesh(armHGeo, mat, n * 2);
    world.cacti.forEach((c, i) => {
      dummy.position.set(c.x, c.y - 0.1, c.z);
      dummy.rotation.set(0, c.rot, 0);
      dummy.scale.setScalar(c.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      ([-1, 1] as const).forEach((side, k) => {
        const cos = Math.cos(c.rot), sin = Math.sin(c.rot);
        const lx = side * 0.45 * c.scale, ly = (side < 0 ? 1.05 : 1.35) * c.scale;
        const wx = c.x + lx * cos, wz = c.z - lx * sin;
        dummy.position.set(wx, c.y + ly - 0.1, wz);
        dummy.rotation.set(0, c.rot, 0);
        dummy.scale.setScalar(c.scale);
        dummy.updateMatrix();
        armsV.setMatrixAt(i * 2 + k, dummy.matrix);
        dummy.position.set(c.x + (lx - side * 0.2 * c.scale) * cos, c.y + ly - 0.1, wz - (lx - side * 0.2 * c.scale) * sin * 0 + (side * 0.2 * c.scale) * -sin);
        dummy.rotation.set(0, c.rot, Math.PI / 2);
        dummy.scale.setScalar(c.scale);
        dummy.updateMatrix();
        armsH.setMatrixAt(i * 2 + k, dummy.matrix);
      });
    });
    trunks.castShadow = armsV.castShadow = armsH.castShadow = true;
    grp.add(trunks, armsV, armsH);
    return grp;
  }, [world]);

  useFrame((state) => {
    const sh = (grassMesh.material as THREE.MeshStandardMaterial).userData.shader as { uniforms?: { uTime?: { value: number } } } | undefined;
    if (sh?.uniforms?.uTime) sh.uniforms.uTime.value = state.clock.elapsedTime;
  });

  return (
    <group>
      <primitive object={grassMesh} />
      <primitive object={flowerHead} />
      <primitive object={flowerStem} />
      <primitive object={rockMesh} />
      <primitive object={mushroom} />
      <primitive object={cactusMesh} />
    </group>
  );
}

/* ---------------- props ---------------- */
function Lamps({ world }: { world: WorldData }) {
  const glowMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffe9b8', emissive: new THREE.Color('#ffc978'), emissiveIntensity: 0.1, roughness: 0.4 }), []);
  const lightRefs = useRef<(THREE.PointLight | null)[]>([]);
  const mats = useMemo(() => ({
    iron: new THREE.MeshStandardMaterial({ color: '#2f3338', roughness: 0.55, metalness: 0.6 }),
    wood: new THREE.MeshStandardMaterial({ map: plankTexture('#6e4f30'), color: '#7d5a38', roughness: 0.95 }),
  }), []);
  useFrame(() => {
    const night = 1 - LIVE.dayFactor;
    glowMat.emissiveIntensity = 0.08 + night * 2.6;
    lightRefs.current.forEach((l) => { if (l) l.intensity = night * 26; });
  });
  return (
    <group>
      {world.lamps.map((l, i) => {
        const y = world.heightAt(l.x, l.z);
        const face = Math.atan2(VILLAGE.x - l.x, VILLAGE.z - l.z);
        return (
          <group key={i} position={[l.x, y, l.z]} rotation={[0, face, 0]}>
            <mesh material={mats.iron} position={[0, 1.7, 0]} castShadow>
              <cylinderGeometry args={[0.055, 0.09, 3.4, 8]} />
            </mesh>
            <mesh material={mats.iron} position={[0, 0.12, 0]}>
              <cylinderGeometry args={[0.16, 0.22, 0.25, 8]} />
            </mesh>
            <mesh material={mats.iron} position={[0, 3.32, 0.3]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.04, 0.04, 0.65, 6]} />
            </mesh>
            <mesh material={mats.iron} position={[0, 3.18, 0.58]}>
              <coneGeometry args={[0.24, 0.16, 8]} />
            </mesh>
            <mesh material={glowMat} position={[0, 3.05, 0.58]}>
              <sphereGeometry args={[0.13, 10, 8]} />
            </mesh>
            {i < 2 && <pointLight ref={(el) => { lightRefs.current[i] = el; }} position={[0, 3, 0.6]} color="#ffb45e" intensity={0} distance={19} decay={2} />}
          </group>
        );
      })}
    </group>
  );
}

function Fences({ world }: { world: WorldData }) {
  const mesh = useMemo(() => {
    const grp = new THREE.Group();
    const postGeo = new THREE.BoxGeometry(0.15, 1.08, 0.15); postGeo.translate(0, 0.54, 0);
    const railGeo = new THREE.BoxGeometry(0.07, 0.1, 1);
    const mat = new THREE.MeshStandardMaterial({ map: plankTexture('#8a6844'), color: '#93704a', roughness: 1 });
    const posts = new THREE.InstancedMesh(postGeo, mat, Math.max(1, world.fences.length));
    const rails = new THREE.InstancedMesh(railGeo, mat, Math.max(2, world.fences.length * 2));
    let ri = 0;
    world.fences.forEach((f, i) => {
      const y = world.heightAt(f.x, f.z);
      dummy.position.set(f.x, y - 0.05, f.z);
      dummy.rotation.set(0, f.rot, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      posts.setMatrixAt(i, dummy.matrix);
      const dx = Math.sin(f.rot), dz = Math.cos(f.rot);
      const mx = f.x + dx * f.len / 2, mz = f.z + dz * f.len / 2;
      const my = world.heightAt(mx, mz);
      ([0.78, 0.44] as const).forEach((ry) => {
        dummy.position.set(mx, my + ry, mz);
        dummy.rotation.set(0, f.rot, 0);
        dummy.scale.set(1, 1, f.len);
        dummy.updateMatrix();
        rails.setMatrixAt(ri++, dummy.matrix);
      });
    });
    posts.castShadow = rails.castShadow = true;
    posts.receiveShadow = rails.receiveShadow = true;
    grp.add(posts, rails);
    return grp;
  }, [world]);
  return <primitive object={mesh} />;
}

function Campfire({ world, x, z, id }: { world: WorldData; x: number; z: number; id: string }) {
  const flameRefs = useRef<(THREE.Mesh | null)[]>([]);
  const lightRef = useRef<THREE.PointLight>(null);
  const y = world.heightAt(x, z);
  const mats = useMemo(() => ({
    stone: new THREE.MeshStandardMaterial({ map: stoneTexture(), color: '#8d877b', roughness: 1 }),
    log: new THREE.MeshStandardMaterial({ map: plankTexture('#5f4225'), color: '#6e4f30', roughness: 1 }),
    flameO: new THREE.MeshStandardMaterial({ color: '#ff7a26', emissive: new THREE.Color('#ff6a1a'), emissiveIntensity: 2.2, transparent: true, opacity: 0.9 }),
    flameY: new THREE.MeshStandardMaterial({ color: '#ffc53c', emissive: new THREE.Color('#ffbe3c'), emissiveIntensity: 2.6, transparent: true, opacity: 0.95 }),
  }), []);
  const stones = useMemo(() => Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2;
    return { x: x + Math.cos(a) * 0.85, z: z + Math.sin(a) * 0.85, rot: a * 3 };
  }), [x, z]);
  useFrame((state) => {
    const lit = LIVE.campfiresLit.get(id) ?? false;
    const t = state.clock.elapsedTime;
    flameRefs.current.forEach((f, i) => {
      if (!f) return;
      const target = lit ? 1 + Math.sin(t * 11 + i * 2.1) * 0.16 + Math.sin(t * 23 + i) * 0.06 : 0.001;
      f.scale.setScalar(THREE.MathUtils.damp(f.scale.x, target, 8, 0.016));
      f.visible = f.scale.x > 0.02;
    });
    if (lightRef.current) lightRef.current.intensity = lit ? 14 + Math.sin(t * 13) * 3 + Math.sin(t * 29) * 1.6 : 0;
  });
  return (
    <group position={[0, 0, 0]}>
      {stones.map((s, i) => (
        <mesh key={i} material={mats.stone} position={[s.x, world.heightAt(s.x, s.z) + 0.08, s.z]} rotation={[0, s.rot, 0]} castShadow>
          <dodecahedronGeometry args={[0.22]} />
        </mesh>
      ))}
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2;
        return (
          <mesh key={i} material={mats.log} position={[x + Math.cos(a) * 0.22, y + 0.16, z + Math.sin(a) * 0.22]} rotation={[Math.PI / 2.6, 0, a]} castShadow>
            <cylinderGeometry args={[0.07, 0.09, 1.05, 7]} />
          </mesh>
        );
      })}
      <mesh ref={(m) => { flameRefs.current[0] = m; }} material={mats.flameO} position={[x, y + 0.62, z]}>
        <coneGeometry args={[0.34, 1.05, 8]} />
      </mesh>
      <mesh ref={(m) => { flameRefs.current[1] = m; }} material={mats.flameY} position={[x, y + 0.55, z]}>
        <coneGeometry args={[0.2, 0.78, 8]} />
      </mesh>
      <mesh ref={(m) => { flameRefs.current[2] = m; }} material={mats.flameO} position={[x + 0.16, y + 0.42, z + 0.08]}>
        <coneGeometry args={[0.16, 0.6, 7]} />
      </mesh>
      <pointLight ref={lightRef} position={[x, y + 1.1, z]} color="#ff9a3c" intensity={10} distance={15} decay={2} />
    </group>
  );
}

function CrystalPickup({ it, world }: { it: Interactable; world: WorldData }) {
  const collected = useGameStore((s) => s.collected.includes(it.id));
  const g = useRef<THREE.Group>(null);
  const y = world.heightAt(it.x, it.z);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({
    color: it.color ?? '#ffd24d', emissive: new THREE.Color(it.color ?? '#ffd24d'), emissiveIntensity: 0.85,
    roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.95, flatShading: true,
  }), [it.color]);
  useFrame((state) => {
    if (g.current) { g.current.rotation.y += 0.016; g.current.position.y = y + 0.75 + Math.sin(state.clock.elapsedTime * 1.8 + it.x) * 0.12; }
  });
  if (collected) return null;
  return (
    <group>
      <group ref={g} position={[it.x, y + 0.75, it.z]}>
        <mesh material={mat} castShadow><coneGeometry args={[0.3, 1.15, 5]} /></mesh>
        <mesh material={mat} position={[0.3, -0.12, 0.1]} rotation={[0, 0, -0.5]}><coneGeometry args={[0.17, 0.7, 5]} /></mesh>
        <mesh material={mat} position={[-0.28, -0.18, -0.08]} rotation={[0.2, 0, 0.55]}><coneGeometry args={[0.14, 0.55, 5]} /></mesh>
      </group>
      <mesh position={[it.x, y + 0.12, it.z]} rotation={[0, it.x, 0]}>
        <dodecahedronGeometry args={[0.45]} />
        <meshStandardMaterial color="#7d7768" roughness={1} flatShading />
      </mesh>
      <pointLight position={[it.x, y + 1, it.z]} color={it.color} intensity={3.2} distance={7} decay={2} />
    </group>
  );
}

function Chest({ world, it }: { world: WorldData; it: Interactable }) {
  const opened = useGameStore((s) => s.collected.includes(it.id));
  const lid = useRef<THREE.Group>(null);
  const y = world.heightAt(it.x, it.z);
  useFrame((_, dt) => {
    if (lid.current) lid.current.rotation.x = THREE.MathUtils.damp(lid.current.rotation.x, opened ? -1.05 : 0, 6, Math.min(dt, 0.05));
  });
  return (
    <group position={[it.x, y, it.z]} rotation={[0, 0.7, 0]}>
      <mesh position={[0, 0.32, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.35, 0.62, 0.8]} />
        <meshStandardMaterial map={plankTexture('#7a5636')} color="#86603c" roughness={0.95} />
      </mesh>
      <group ref={lid} position={[0, 0.62, -0.4]}>
        <mesh position={[0, 0.1, 0.4]} castShadow>
          <boxGeometry args={[1.42, 0.28, 0.86]} />
          <meshStandardMaterial map={plankTexture('#7a5636')} color="#86603c" roughness={0.95} />
        </mesh>
      </group>
      {[-0.45, 0, 0.45].map((x, i) => (
        <mesh key={i} position={[x, 0.48, 0]}><boxGeometry args={[0.1, 1.0, 0.86]} /><meshStandardMaterial color="#3a3f45" roughness={0.5} metalness={0.6} /></mesh>
      ))}
      <mesh position={[0, 0.55, 0.44]}>
        <boxGeometry args={[0.3, 0.34, 0.08]} />
        <meshStandardMaterial color="#d9a03c" roughness={0.3} metalness={0.8} emissive={new THREE.Color('#d9a03c')} emissiveIntensity={opened ? 0.4 : 0.05} />
      </mesh>
      {opened && (
        <mesh position={[0, 0.72, 0]}>
          <octahedronGeometry args={[0.22]} />
          <meshStandardMaterial color="#ffd24d" emissive={new THREE.Color('#ffb52e')} emissiveIntensity={1.4} flatShading />
        </mesh>
      )}
    </group>
  );
}

function StaticSign({ world, it }: { world: WorldData; it: Interactable }) {
  const y = world.heightAt(it.x, it.z);
  const tex = useMemo(() => signTexture(it.title ?? 'Sign', wrapText(it.text ?? '', 30).slice(0, 4)), [it]);
  return (
    <group position={[it.x, y, it.z]} rotation={[0, it.id === 'sign-plaza' ? Math.atan2(24 - it.x, 48 - it.z) : 0.35, 0]}>
      <mesh position={[0, 0.95, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.1, 1.9, 8]} />
        <meshStandardMaterial map={plankTexture('#6e4f30')} color="#7d5a38" roughness={1} />
      </mesh>
      <mesh position={[0, 1.5, 0.02]} castShadow>
        <boxGeometry args={[1.5, 0.95, 0.07]} />
        <meshStandardMaterial map={plankTexture('#8a6844')} color="#97744c" roughness={0.95} />
      </mesh>
      <mesh position={[0, 1.5, 0.065]}>
        <planeGeometry args={[1.42, 0.88]} />
        <meshStandardMaterial map={tex} roughness={0.9} />
      </mesh>
    </group>
  );
}

function TrafficVehicle({ world }: { world: WorldData }) {
  const group = useRef<THREE.Group>(null!);
  const wheels = useRef<THREE.Group[]>([]);
  const lightRef = useRef<THREE.PointLight>(null);
  const curve = useMemo(() => new THREE.CatmullRomCurve3(world.trafficPath.map((p) => new THREE.Vector3(p.x, 0, p.z)), false, 'catmullrom', 0.3), [world]);
  const state = useRef({ u: 0.22, dir: 1, speed: 5.2, wait: 0 });
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    if (useGameStore.getState().mode === 'paused') return;
    const s = state.current;
    const len = curve.getLength();
    if (s.wait > 0) s.wait -= dt;
    else {
      s.u += (dt * s.speed * s.dir) / len;
      if (s.u > 0.985) { s.u = 0.985; s.dir = -1; s.wait = 2.2; }
      if (s.u < 0.015) { s.u = 0.015; s.dir = 1; s.wait = 2.2; }
    }
    const pos = curve.getPointAt(s.u);
    const tan = curve.getTangentAt(s.u);
    const y = world.heightAt(pos.x, pos.z) + 0.22;
    group.current?.position.set(pos.x, y, pos.z);
    if (group.current) group.current.rotation.y = Math.atan2(tan.x * s.dir, tan.z * s.dir);
    if (s.wait <= 0) wheels.current.forEach((w) => { if (w) w.rotation.x += (dt * s.speed * s.dir) / 0.34; });
    LIVE.playerPos && null;
    (LIVE as unknown as { vehiclePos: { x: number; z: number } }).vehiclePos = { x: pos.x, z: pos.z };
    if (lightRef.current) lightRef.current.intensity = (1 - LIVE.dayFactor) * 22;
  });
  return (
    <group ref={group}>
      <VehicleMesh spec={{ color: '#3e7d6b', kind: 'car' }} wheelsRef={wheels} moving />
      <pointLight ref={lightRef} position={[0, 1, 2.6]} color="#ffd9a0" intensity={0} distance={17} decay={2} />
    </group>
  );
}

function Bunting({ world }: { world: WorldData }) {
  const lanternMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffe2ae', emissive: new THREE.Color('#ffb45e'), emissiveIntensity: 0.25, roughness: 0.6 }), []);
  useFrame(() => { lanternMat.emissiveIntensity = 0.2 + (1 - LIVE.dayFactor) * 2.2; });
  const { flags, lanterns } = useMemo(() => {
    const lamps = world.lamps.slice(0, 6);
    const out: { x: number; y: number; z: number; rot: number; color: string }[] = [];
    const lanternPts: { x: number; y: number; z: number }[] = [];
    const colors = ['#c94f38', '#d9a03c', '#3e7ca3', '#5d8a4a', '#ff7eb0', '#f3ead6'];
    for (let i = 0; i < lamps.length; i++) {
      const a = lamps[i], b = lamps[(i + 1) % lamps.length];
      const ya = world.heightAt(a.x, a.z) + 3.3, yb = world.heightAt(b.x, b.z) + 3.3;
      for (let j = 1; j < 9; j++) {
        const t = j / 9;
        const sag = Math.sin(t * Math.PI) * -0.85;
        const px = a.x + (b.x - a.x) * t, py = ya + (yb - ya) * t + sag, pz = a.z + (b.z - a.z) * t;
        out.push({ x: px, y: py, z: pz, rot: Math.atan2(b.x - a.x, b.z - a.z), color: colors[(i * 3 + j) % colors.length] });
        if (j % 2 === 0) lanternPts.push({ x: px, y: py - 0.3, z: pz });
      }
    }
    return { flags: out, lanterns: lanternPts };
  }, [world]);
  return (
    <group>
      {flags.map((f, i) => (
        <mesh key={i} position={[f.x, f.y - 0.16, f.z]} rotation={[0, f.rot, 0]}>
          <coneGeometry args={[0.17, 0.34, 3]} />
          <meshStandardMaterial color={f.color} roughness={0.9} flatShading side={THREE.DoubleSide} />
        </mesh>
      ))}
      {lanterns.map((l, i) => (
        <mesh key={'lan' + i} material={lanternMat} position={[l.x, l.y, l.z]} scale={[1, 1.25, 1]}>
          <sphereGeometry args={[0.11, 8, 6]} />
        </mesh>
      ))}
    </group>
  );
}

export default function WorldObjects({ world }: { world: WorldData }) {
  const roadGeos = useMemo(() => world.roadPaths.map((p, i) => ({ geo: roadGeometry(world, p.points, p.width), kind: p.kind, key: 'road-' + i })), [world]);
  const plazaGeo = useMemo(() => discGeometry(world, VILLAGE.x, VILLAGE.z, 13, 0.14), [world]);
  const hamletGeo = useMemo(() => discGeometry(world, 112, 44, 10, 0.13), [world]);
  const buildingBaseY = useMemo(() => world.buildings.map((b) => {
    const corners: [number, number][] = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    let min = Infinity;
    for (const [sx, sz] of corners) {
      const lx = sx * b.w * 0.62, lz = sz * b.d * 0.62;
      const wx = b.x + lx * Math.cos(b.rotY) + lz * Math.sin(b.rotY);
      const wz = b.z - lx * Math.sin(b.rotY) + lz * Math.cos(b.rotY);
      min = Math.min(min, world.heightAt(wx, wz));
    }
    return min - 0.55;
  }), [world]);

  const wellY = world.heightAt(21, 42);

  return (
    <group>
      <Terrain world={world} />
      {roadGeos.map((r) => (
        <mesh key={r.key} geometry={r.geo} receiveShadow>
          <meshStandardMaterial map={roadTexture(r.kind)} roughness={1} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
        </mesh>
      ))}
      <mesh geometry={plazaGeo} receiveShadow>
        <meshStandardMaterial map={roadTexture('road')} roughness={1} polygonOffset polygonOffsetFactor={-3} polygonOffsetUnits={-3} />
      </mesh>
      <mesh geometry={hamletGeo} receiveShadow>
        <meshStandardMaterial map={roadTexture('path')} roughness={1} polygonOffset polygonOffsetFactor={-3} polygonOffsetUnits={-3} />
      </mesh>

      <ChunkTrees world={world} />
      <Scatter world={world} />
      <Fences world={world} />
      <Lamps world={world} />
      <Bunting world={world} />

      {/* buildings */}
      {world.buildings.map((b, i) => <BuildingMesh key={b.id} spec={b} baseY={buildingBaseY[i]} />)}

      {/* parked vehicles */}
      {world.vehicles.map((v) => (
        <group key={v.id} position={[v.x, world.heightAt(v.x, v.z) + 0.18, v.z]} rotation={[0, v.rotY, 0]}>
          <VehicleMesh spec={{ color: v.color, kind: v.kind }} />
        </group>
      ))}
      <TrafficVehicle world={world} />

      {/* crates & barrels */}
      {world.crates.map((c, i) => (
        <group key={'cr' + i} position={[c.x, world.heightAt(c.x, c.z), c.z]} rotation={[0, c.rot, 0]}>
          <mesh position={[0, 0.42 * c.s, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.85 * c.s, 0.85 * c.s, 0.85 * c.s]} />
            <meshStandardMaterial map={plankTexture('#a07a4e')} color="#a9835a" roughness={1} />
          </mesh>
          {i % 3 === 0 && (
            <mesh position={[0.1, 1.15 * c.s, 0]} rotation={[0, 0.5, 0]} castShadow>
              <boxGeometry args={[0.62 * c.s, 0.62 * c.s, 0.62 * c.s]} />
              <meshStandardMaterial map={plankTexture('#8a6844')} color="#97744c" roughness={1} />
            </mesh>
          )}
        </group>
      ))}
      {world.barrels.map((b, i) => (
        <mesh key={'ba' + i} position={[b.x, world.heightAt(b.x, b.z) + 0.42, b.z]} castShadow receiveShadow>
          <cylinderGeometry args={[0.34, 0.3, 0.85, 12]} />
          <meshStandardMaterial map={plankTexture('#8a6844')} color="#93704a" roughness={1} />
        </mesh>
      ))}

      {/* market stalls */}
      {world.stalls.map((s, i) => {
        const y = world.heightAt(s.x, s.z);
        return (
          <group key={'st' + i} position={[s.x, y, s.z]} rotation={[0, s.rot, 0]}>
            {([[-1.1, -0.7], [1.1, -0.7], [-1.1, 0.7], [1.1, 0.7]] as const).map(([px, pz], j) => (
              <mesh key={j} position={[px, 1.05, pz]} castShadow>
                <cylinderGeometry args={[0.05, 0.06, 2.1, 7]} />
                <meshStandardMaterial map={plankTexture('#6e4f30')} color="#7d5a38" roughness={1} />
              </mesh>
            ))}
            <mesh position={[0, 0.85, 0]} castShadow receiveShadow>
              <boxGeometry args={[2.5, 0.12, 1.6]} />
              <meshStandardMaterial map={plankTexture('#8a6844')} color="#97744c" roughness={1} />
            </mesh>
            <mesh position={[0, 2.18, 0]} rotation={[0.18, 0, 0]} castShadow>
              <boxGeometry args={[2.8, 0.07, 2.0]} />
              <meshStandardMaterial map={stripedTexture(s.color, '#f3ead6')} roughness={0.95} side={THREE.DoubleSide} />
            </mesh>
            {[-0.7, 0, 0.7].map((fx, j) => (
              <group key={j} position={[fx, 1.08, (j % 2 ? 0.3 : -0.25)]}>
                <mesh><boxGeometry args={[0.55, 0.22, 0.4]} /><meshStandardMaterial map={plankTexture('#a07a4e')} color="#a9835a" roughness={1} /></mesh>
                {[-0.15, 0.05, 0.22].map((ox, k) => (
                  <mesh key={k} position={[ox, 0.18, 0]}>
                    <sphereGeometry args={[0.11, 8, 6]} />
                    <meshStandardMaterial color={['#e8643c', '#ffd24d', '#b8d95e'][(j + k) % 3]} roughness={0.7} />
                  </mesh>
                ))}
              </group>
            ))}
          </group>
        );
      })}

      {/* well */}
      <group position={[21, wellY, 42]}>
        <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[1.05, 1.15, 1.0, 14]} />
          <meshStandardMaterial map={stoneTexture()} color="#9a9488" roughness={1} />
        </mesh>
        <mesh position={[0, 1.0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.82, 18]} />
          <meshStandardMaterial color="#13262e" roughness={0.25} />
        </mesh>
        {[-1, 1].map((sx, i) => (
          <mesh key={i} position={[sx * 1.05, 1.45, 0]} castShadow>
            <boxGeometry args={[0.12, 1.9, 0.12]} />
            <meshStandardMaterial map={plankTexture('#6e4f30')} color="#7d5a38" roughness={1} />
          </mesh>
        ))}
        <mesh position={[0, 2.28, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.06, 0.06, 2.2, 8]} />
          <meshStandardMaterial color="#5f4225" roughness={1} />
        </mesh>
        {[-1, 1].map((sx, i) => (
          <mesh key={'r' + i} position={[sx * 0.52, 2.72, 0]} rotation={[0, 0, sx * 0.62]} castShadow>
            <boxGeometry args={[1.55, 0.07, 1.15]} />
            <meshStandardMaterial map={stripedTexture('#8a5a3c', '#6e4a30')} color="#8a6544" roughness={1} />
          </mesh>
        ))}
        <mesh position={[0, 1.85, 0]}>
          <cylinderGeometry args={[0.015, 0.015, 0.7, 5]} />
          <meshStandardMaterial color="#4a3a28" roughness={1} />
        </mesh>
        <mesh position={[0, 1.45, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.13, 0.3, 10]} />
          <meshStandardMaterial map={plankTexture('#8a6844')} color="#97744c" roughness={1} />
        </mesh>
      </group>

      {/* rustic log bridge over the falls stream */}
      <group position={[-18, 0, -118]} rotation={[0, 0.25, 0]}>
        {[-0.55, 0.55].map((dx, i) => (
          <mesh key={i} position={[dx, Math.max(world.heightAt(-18 + dx, -118), WATER_Y) + 0.75, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.14, 0.14, 7.5, 8]} />
            <meshStandardMaterial map={plankTexture('#7a5636')} color="#86603c" roughness={1} />
          </mesh>
        ))}
        {Array.from({ length: 9 }, (_, i) => (
          <mesh key={'p' + i} position={[-3 + i * 0.75, Math.max(world.heightAt(-18, -118), WATER_Y) + 0.92, 0]} castShadow>
            <boxGeometry args={[0.62, 0.08, 1.7]} />
            <meshStandardMaterial map={plankTexture('#8a6844')} color="#97744c" roughness={1} />
          </mesh>
        ))}
      </group>

      <Campfire world={world} x={VILLAGE.x + 4} z={VILLAGE.z + 2} id="village-fire" />
      <Campfire world={world} x={-16} z={-31} id="lake-fire" />

      {world.interactables.filter((i) => i.kind === 'sign').map((it) => <StaticSign key={it.id} world={world} it={it} />)}
      {world.interactables.filter((i) => i.kind === 'pickup').map((it) => <CrystalPickup key={it.id} world={world} it={it} />)}
      {world.interactables.filter((i) => i.kind === 'chest').map((it) => <Chest key={it.id} world={world} it={it} />)}
      {/* waterfall viewpoint marker rocks frame */}
      <group position={[WATERFALL.x, world.heightAt(WATERFALL.x, WATERFALL.z + 10), WATERFALL.z + 10]}>
        <mesh position={[-4.5, 0.5, 3]} rotation={[0, 0.4, 0]} castShadow><dodecahedronGeometry args={[1.1]} /><meshStandardMaterial color="#7d7768" roughness={1} flatShading /></mesh>
        <mesh position={[4.8, 0.4, 2.6]} rotation={[0, 1.2, 0]} castShadow><dodecahedronGeometry args={[0.9]} /><meshStandardMaterial color="#8d877b" roughness={1} flatShading /></mesh>
      </group>
      <group position={[LAKE.x, WATER_Y, LAKE.z - 58]}>
        <mesh position={[0, -WATER_Y + world.heightAt(LAKE.x, LAKE.z - 58) + 0.4, 0]}>
          <dodecahedronGeometry args={[0.8]} />
          <meshStandardMaterial color="#8d877b" roughness={1} flatShading />
        </mesh>
      </group>
    </group>
  );
}
