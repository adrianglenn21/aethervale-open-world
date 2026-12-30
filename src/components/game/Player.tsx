import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import type { WorldData } from '../../types/game';
import ProceduralCharacter, { type AnimState, idleAnim } from '../../systems/characters/ProceduralCharacter';
import { playerSpec } from '../../systems/world/WorldGenerator';
import { WATER_Y, LAKE } from '../../systems/world/WorldGenerator';
import { LIVE, useGameStore } from '../../stores/gameStore';
import { angleLerp, clamp } from '../../utils/noise';
import { sound } from '../../systems/audio/SoundEngine';

const ZONES: { id: string; label: string; test: (x: number, z: number, h: number) => boolean }[] = [
  { id: 'village', label: 'Aethervale Village', test: (x, z) => Math.hypot(x - 24, z - 48) < 42 },
  { id: 'lake', label: 'Silvermere Lake', test: (x, z) => Math.hypot(x - LAKE.x, z - LAKE.z) < 62 },
  { id: 'waterfall', label: 'Silvermere Falls', test: (x, z) => Math.hypot(x + 18, z + 142) < 42 },
  { id: 'eastfield', label: 'Eastfield', test: (x, z) => Math.hypot(x - 112, z - 44) < 42 },
  { id: 'desert', label: 'Sunbaked Basin', test: (x, z) => x > 88 && z > 88 },
  { id: 'peaks', label: 'The High Peaks', test: (_x, _z, h) => h > 25 },
  { id: 'forest', label: 'Whisperwood', test: (x, z) => Math.hypot(x + 96, z + 62) < 46 },
];

/**
 * Third-person (or first-person) player controller.
 * WASD + pointer-lock mouse camera, Shift sprint with stamina, Space jump,
 * terrain following, circle-collider push-out, wading slowdown, fall damage,
 * smooth damped camera with terrain/building pull-in.
 */
export default function Player({ world }: { world: WorldData }) {
  const group = useRef<THREE.Group>(null!);
  const anim = useRef<AnimState>(idleAnim());
  const { camera, gl } = useThree() as unknown as { camera: THREE.PerspectiveCamera; gl: THREE.WebGLRenderer };
  const st = useRef({
    pos: new THREE.Vector3(LIVE.playerPos.x, LIVE.playerPos.y || world.heightAt(LIVE.playerPos.x, LIVE.playerPos.z), LIVE.playerPos.z),
    vel: new THREE.Vector3(),
    vy: 0,
    grounded: true,
    yaw: Math.PI,
    camPos: new THREE.Vector3(LIVE.playerPos.x, (LIVE.playerPos.y || 3) + 4, LIVE.playerPos.z + 7),
    jumpQueued: false,
    stepAcc: 0,
    zoneTimer: 0,
    lastDamageAt: -99,
    dragging: false,
    lastMouse: { x: 0, y: 0 },
    staminaDelay: 0,
  });
  const keys = useRef<Set<string>>(new Set());
  const buildingColliders = useMemo(() => world.buildings.map((b) => ({ x: b.x, z: b.z, r: Math.max(b.w, b.d) * 0.62 + 0.35 })), [world]);

  // (re)spawn whenever a run starts — but not when the canvas merely
  // remounts (quality/shadow changes), which keeps the same runId.
  const storeRunId = useGameStore((s) => s.runId);
  const prevRunId = useRef(storeRunId);
  useEffect(() => {
    if (prevRunId.current === storeRunId) return;
    prevRunId.current = storeRunId;
    const s = st.current;
    const rp = LIVE.restorePos;
    const sx = rp ? rp.x : world.spawn.x;
    const sz = rp ? rp.z : world.spawn.z;
    s.pos.set(sx, world.heightAt(sx, sz), sz);
    if (rp) s.pos.y = Math.max(s.pos.y, rp.y - 2);
    s.vel.set(0, 0, 0);
    s.vy = 0;
    s.grounded = true;
    s.yaw = Math.PI;
    LIVE.camYaw = 0;
    LIVE.camPitch = 0.34;
    s.camPos.set(sx, s.pos.y + 5, sz + 9);
    LIVE.restorePos = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeRunId]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.repeat) return;
      keys.current.add(e.code);
      if (e.code === 'Space') { st.current.jumpQueued = true; e.preventDefault(); }
      if (e.code === 'KeyF') {
        const cur = useGameStore.getState().settings.cameraMode;
        useGameStore.getState().setSettings({ cameraMode: cur === 'third' ? 'first' : 'third' });
      }
    };
    const ku = (e: KeyboardEvent) => keys.current.delete(e.code);
    const mm = (e: MouseEvent) => {
      const locked = document.pointerLockElement === gl.domElement;
      const s = st.current;
      let dx = 0, dy = 0;
      if (locked) { dx = e.movementX; dy = e.movementY; }
      else if (s.dragging) { dx = e.clientX - s.lastMouse.x; dy = e.clientY - s.lastMouse.y; }
      else return;
      s.lastMouse = { x: e.clientX, y: e.clientY };
      const sens = 0.0023 * useGameStore.getState().settings.sensitivity;
      const inv = useGameStore.getState().settings.invertY ? -1 : 1;
      LIVE.camYaw -= dx * sens;
      LIVE.camPitch = clamp(LIVE.camPitch + dy * sens * inv, -0.28, 1.15);
    };
    const pd = (e: PointerEvent) => {
      const s = st.current;
      s.dragging = true;
      s.lastMouse = { x: e.clientX, y: e.clientY };
      if (useGameStore.getState().mode === 'playing' && document.pointerLockElement !== gl.domElement) {
        try { const p = gl.domElement.requestPointerLock() as unknown as Promise<void> | undefined; if (p?.catch) p.catch(() => undefined); } catch { /* drag fallback remains */ }
      }
    };
    const pu = () => { st.current.dragging = false; };
    const plc = () => {
      LIVE.pointerLocked = document.pointerLockElement === gl.domElement;
      if (!LIVE.pointerLocked && useGameStore.getState().mode === 'playing') {
        // Esc exits pointer-lock without a key event in some browsers.
        useGameStore.getState().setMode('paused');
      }
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('mousemove', mm);
    gl.domElement.addEventListener('pointerdown', pd);
    window.addEventListener('pointerup', pu);
    document.addEventListener('pointerlockchange', plc);
    return () => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('mousemove', mm);
      gl.domElement.removeEventListener('pointerdown', pd);
      window.removeEventListener('pointerup', pu);
      document.removeEventListener('pointerlockchange', plc);
    };
  }, [gl]);

  const tmp = useMemo(() => ({
    fwd: new THREE.Vector3(), right: new THREE.Vector3(), wish: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0),
    desired: new THREE.Vector3(), head: new THREE.Vector3(), look: new THREE.Vector3(),
  }), []);

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const s = st.current;
    const store = useGameStore.getState();
    const mode = store.mode;
    const t = state.clock.elapsedTime;

    // camera FOV from settings
    const cam = camera as THREE.PerspectiveCamera;
    if (cam && Math.abs(cam.fov - store.settings.fov) > 0.01) { cam.fov = store.settings.fov; cam.updateProjectionMatrix(); }

    if (mode === 'menu') {
      // cinematic orbit over the village plaza, hero framing toward the lake + peaks
      LIVE.menuOrbit += dt * 0.04;
      const a = LIVE.menuOrbit;
      const cx = 20 + Math.sin(a) * 44;
      const cz = 44 + Math.cos(a) * 44;
      const cy = 17 + Math.sin(a * 0.7) * 2.5;
      camera.position.set(cx, cy, cz);
      camera.lookAt(-6, 6.5, -60);
      const px = 16, pz = 60;
      group.current?.position.set(px, world.heightAt(px, pz), pz);
      if (group.current) group.current.rotation.y = Math.PI + Math.sin(t * 0.2) * 0.15;
      anim.current.speed = 0; anim.current.grounded = true; anim.current.talking = false;
      LIVE.playerPos = { x: px, y: world.heightAt(px, pz), z: pz };
      return;
    }
    if (mode === 'paused') return;

    // ---- input direction (camera relative) ----
    const k = keys.current;
    let ix = ((k.has('KeyD') || k.has('ArrowRight')) ? 1 : 0) - ((k.has('KeyA') || k.has('ArrowLeft')) ? 1 : 0);
    let iz = ((k.has('KeyW') || k.has('ArrowUp')) ? 1 : 0) - ((k.has('KeyS') || k.has('ArrowDown')) ? 1 : 0);
    if (Math.abs(LIVE.touch.x) > 0.08 || Math.abs(LIVE.touch.y) > 0.08) { ix = LIVE.touch.x; iz = -LIVE.touch.y; }
    const il = Math.hypot(ix, iz);
    if (il > 1) { ix /= il; iz /= il; }

    const yaw = LIVE.camYaw;
    tmp.fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    tmp.right.crossVectors(tmp.fwd, tmp.up);
    tmp.wish.set(0, 0, 0).addScaledVector(tmp.fwd, iz).addScaledVector(tmp.right, ix);
    const hasWish = tmp.wish.lengthSq() > 0.0001;
    if (hasWish) tmp.wish.normalize();

    const wantSprint = (k.has('ShiftLeft') || k.has('ShiftRight') || LIVE.touch.sprint) && iz > -0.1;
    const groundH = world.heightAt(s.pos.x, s.pos.z);
    const wading = groundH < WATER_Y - 0.4 && s.pos.y - groundH < 1.4;
    let speed = 5.4;
    LIVE.sprinting = false;
    if (wantSprint && hasWish && LIVE.stamina > 1) {
      speed = 9.6;
      LIVE.sprinting = true;
      LIVE.stamina = Math.max(0, LIVE.stamina - dt * 20);
      s.staminaDelay = 0.9;
    } else {
      s.staminaDelay -= dt;
      if (s.staminaDelay <= 0) LIVE.stamina = Math.min(100, LIVE.stamina + dt * 17);
    }
    if (wading) speed *= 0.55;

    const accel = s.grounded ? 11 : 2.4;
    tmp.wish.multiplyScalar(hasWish ? speed : 0);
    s.vel.x = THREE.MathUtils.damp(s.vel.x, tmp.wish.x, accel, dt);
    s.vel.z = THREE.MathUtils.damp(s.vel.z, tmp.wish.z, accel, dt);

    // ---- jump / gravity ----
    if ((s.jumpQueued || LIVE.touch.jump) && s.grounded) {
      s.vy = 8.6;
      s.grounded = false;
      s.jumpQueued = false;
      LIVE.touch.jump = false;
      sound.jump();
    }
    s.jumpQueued = false;
    LIVE.touch.jump = false;
    if (!s.grounded || s.vy > 0) {
      s.vy -= 23 * dt;
      s.pos.y += s.vy * dt;
    }

    s.pos.x += s.vel.x * dt;
    s.pos.z += s.vel.z * dt;

    // world bounds
    const rr = Math.hypot(s.pos.x, s.pos.z);
    if (rr > 260) { s.pos.x *= 260 / rr; s.pos.z *= 260 / rr; }

    // circle colliders (buildings, hero trees, boulders, props, vehicles)
    const pr = 0.45;
    for (const c of world.colliders) {
      const dx = s.pos.x - c.x, dz = s.pos.z - c.z;
      const min = c.r + pr;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        s.pos.x = c.x + (dx / d) * min;
        s.pos.z = c.z + (dz / d) * min;
      }
    }

    const gh = world.heightAt(s.pos.x, s.pos.z);
    if (s.pos.y <= gh) {
      if (!s.grounded && s.vy < -13) {
        const dmg = Math.min(38, (-s.vy - 13) * 3.2);
        LIVE.health = Math.max(4, LIVE.health - dmg);
        s.lastDamageAt = t;
        sound.land();
        store.showToast('Rough landing!', `You took ${Math.round(dmg)} damage. Press Space to soften falls — or walk down steep slopes.`);
      } else if (!s.grounded) {
        sound.land();
      }
      s.pos.y = gh;
      s.vy = 0;
      s.grounded = true;
    } else if (s.pos.y - gh > 0.05) {
      s.grounded = false;
    }

    // submerged safety: don't sink below lake bed visual, slow wade handled above
    const hSpeed = Math.hypot(s.vel.x, s.vel.z);
    if (hSpeed > 0.4) {
      s.yaw = angleLerp(s.yaw, Math.atan2(s.vel.x, s.vel.z), 1 - Math.exp(-dt * 11));
      s.stepAcc += hSpeed * dt;
      const stride = LIVE.sprinting ? 3.1 : 2.2;
      if (s.stepAcc > stride) { s.stepAcc = 0; sound.footstep(LIVE.sprinting); }
    }

    // health regen after calm period
    if (t - s.lastDamageAt > 6 && LIVE.health < 100) LIVE.health = Math.min(100, LIVE.health + dt * 2.2);
    if (LIVE.health <= 4.5) {
      LIVE.health = 55;
      s.pos.set(world.spawn.x, world.heightAt(world.spawn.x, world.spawn.z), world.spawn.z);
      s.vel.set(0, 0, 0); s.vy = 0;
      store.showToast('You fainted and woke on the trail', 'Aethervale is forgiving — but watch those cliff edges.');
    }

    // ---- zone discovery ----
    s.zoneTimer -= dt;
    if (s.zoneTimer <= 0) {
      s.zoneTimer = 0.4;
      for (const z of ZONES) {
        if (z.test(s.pos.x, s.pos.z, gh) && !useGameStore.getState().visited.includes(z.id)) {
          useGameStore.getState().addVisited(z.id);
          LIVE.zone = z.id;
          sound.discover();
          store.showToast('Discovered: ' + z.label, z.id === 'waterfall' ? 'Hint: an old chest rests by the falls.' : undefined);
          break;
        }
      }
      // lake water ambience by proximity
      const dl = Math.hypot(s.pos.x - LAKE.x, s.pos.z - LAKE.z);
      sound.setWater(clamp(1 - dl / 110, 0, 1) * 0.16);
    }

    // ---- place character + animation state ----
    group.current?.position.copy(s.pos);
    if (group.current) group.current.rotation.y = s.yaw;
    anim.current.speed = hSpeed;
    anim.current.vy = s.vy;
    anim.current.grounded = s.grounded;
    anim.current.sprint = LIVE.sprinting;
    anim.current.talking = false;

    LIVE.playerPos = { x: s.pos.x, y: s.pos.y, z: s.pos.z };
    LIVE.playerYaw = s.yaw;
    LIVE.speed = hSpeed;
    LIVE.grounded = s.grounded;
    LIVE.airborneVy = s.vy;

    // ---- camera ----
    const first = store.settings.cameraMode === 'first';
    tmp.head.set(s.pos.x, s.pos.y + 1.62, s.pos.z);
    if (first) {
      camera.position.copy(tmp.head);
      const p = LIVE.camPitch;
      tmp.look.set(
        tmp.head.x - Math.sin(yaw) * Math.cos(p) * 10,
        tmp.head.y - Math.sin(p) * 10,
        tmp.head.z - Math.cos(yaw) * Math.cos(p) * 10,
      );
      camera.lookAt(tmp.look);
      s.camPos.copy(tmp.head);
    } else {
      const dist0 = 7.2;
      const cp = Math.cos(LIVE.camPitch), sp = Math.sin(LIVE.camPitch);
      // pull camera in if a sample along the boom hits terrain or a building
      let dist = dist0;
      for (let f = 1; f >= 0.28; f -= 0.12) {
        const d = dist0 * f;
        const px = s.pos.x + Math.sin(yaw) * cp * d;
        const pz = s.pos.z + Math.cos(yaw) * cp * d;
        const py = s.pos.y + 1.7 + sp * d;
        let blocked = py < world.heightAt(px, pz) + 0.55;
        if (!blocked) {
          for (const b of buildingColliders) {
            const dx = px - b.x, ddz = pz - b.z;
            if (dx * dx + ddz * ddz < b.r * b.r && py < s.pos.y + 9) { blocked = true; break; }
          }
        }
        dist = d;
        if (!blocked) break;
      }
      tmp.desired.set(
        s.pos.x + Math.sin(yaw) * cp * dist,
        Math.max(s.pos.y + 1.7 + sp * dist, world.heightAt(s.pos.x + Math.sin(yaw) * cp * dist, s.pos.z + Math.cos(yaw) * cp * dist) + 0.6),
        s.pos.z + Math.cos(yaw) * cp * dist,
      );
      const k2 = 1 - Math.exp(-dt * 16);
      s.camPos.lerp(tmp.desired, k2);
      camera.position.copy(s.camPos);
      tmp.look.set(s.pos.x, s.pos.y + 1.55, s.pos.z);
      camera.lookAt(tmp.look);
    }
  });

  return (
    <group ref={group}>
      <ProceduralCharacter spec={playerSpec} anim={anim} />
    </group>
  );
}
