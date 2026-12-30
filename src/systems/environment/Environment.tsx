import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import type { WorldData } from '../../types/game';
import { LIVE, useGameStore } from '../../stores/gameStore';
import { WATER_Y, LAKE, POND, WATERFALL } from '../world/WorldGenerator';
import { mulberry32, clamp, smoothstep, lerp } from '../../utils/noise';
import { sound } from '../audio/SoundEngine';

const DAY_LENGTH = 420; // seconds per full day at 1x

const skyVert = /* glsl */`
varying vec3 vWorld;
void main(){
  vec4 wp = modelMatrix * vec4(position,1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
}`;
const skyFrag = /* glsl */`
uniform vec3 topColor; uniform vec3 horizonColor; uniform float haze;
varying vec3 vWorld;
void main(){
  float h = normalize(vWorld - cameraPosition).y;
  float t = pow(max(h, 0.0), 0.55);
  vec3 col = mix(horizonColor, topColor, t);
  col = mix(col, horizonColor, (1.0 - smoothstep(0.0, 0.18, h)) * haze * 0.6);
  gl_FragColor = vec4(col, 1.0);
}`;

const waterVert = /* glsl */`
uniform float uTime;
varying vec3 vWorld; varying vec2 vUv;
void main(){
  vUv = uv;
  vec3 p = position;
  vec4 wp0 = modelMatrix * vec4(p,1.0);
  wp0.y += sin(wp0.x*0.35 + uTime*1.4) * 0.045 + cos(wp0.z*0.3 + uTime*1.1) * 0.045;
  vWorld = wp0.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp0;
}`;
const waterFrag = /* glsl */`
uniform float uTime; uniform vec3 uDeep; uniform vec3 uShallow; uniform float uOpacity;
varying vec3 vWorld; varying vec2 vUv;
void main(){
  float w1 = sin(vWorld.x*0.55 + uTime*1.6) * sin(vWorld.z*0.48 - uTime*1.25);
  float w2 = sin(vWorld.x*1.7 - uTime*2.2 + vWorld.z*1.3);
  float sparkle = smoothstep(0.86, 1.0, w1*0.5 + w2*0.5);
  vec3 viewDir = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - max(viewDir.y, 0.0), 2.0);
  vec3 col = mix(uDeep, uShallow, 0.35 + w1*0.18 + fres*0.35);
  col += sparkle * vec3(0.35, 0.38, 0.4);
  float edge = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x) * smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
  gl_FragColor = vec4(col, uOpacity * clamp(edge + 0.55, 0.55, 1.0));
}`;

const fallsFrag = /* glsl */`
uniform float uTime;
varying vec2 vUv;
void main(){
  float streak = sin(vUv.x*90.0 + sin(vUv.y*7.0 - uTime*2.2)*2.0) * 0.5 + 0.5;
  float streak2 = sin(vUv.x*36.0 - uTime*3.1 + vUv.y*4.0) * 0.5 + 0.5;
  float flow = fract(vUv.y*2.4 + uTime*0.85 + streak*0.05);
  float bands = smoothstep(0.0, 0.35, flow) * smoothstep(1.0, 0.55, flow);
  float edge = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
  float topFade = smoothstep(1.0, 0.82, vUv.y);
  float foam = smoothstep(0.16, 0.0, vUv.y) * (0.65 + streak2*0.35);
  vec3 col = mix(vec3(0.62,0.85,0.95), vec3(0.95,0.99,1.0), bands*0.6 + streak*0.25);
  float alpha = edge * topFade * (0.55 + bands*0.3 + foam) ;
  gl_FragColor = vec4(col, alpha*0.92);
}`;

function ribbonGeometry(world: WorldData, pts: { x: number; z: number }[], width: number, yFn: (x: number, z: number) => number) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  pts.forEach((p, i) => {
    const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
    let dx = next.x - prev.x, dz = next.z - prev.z;
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const nx = -dz, nz = dx;
    const lx = p.x + nx * width / 2, lz = p.z + nz * width / 2;
    const rx = p.x - nx * width / 2, rz = p.z - nz * width / 2;
    pos.push(lx, yFn(lx, lz), lz, rx, yFn(rx, rz), rz);
    uv.push(0, i * 1.5, 1, i * 1.5);
    if (i > 0) {
      const a = (i - 1) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export default function Environment({ world }: { world: WorldData }) {
  const { scene, camera, gl } = useThree();
  const frameCount = useRef(0);
  const sunRef = useRef<THREE.DirectionalLight>(null!);
  const sunTarget = useRef<THREE.Object3D>(null!);
  const hemiRef = useRef<THREE.HemisphereLight>(null!);
  const ambRef = useRef<THREE.AmbientLight>(null!);
  const skyRef = useRef<THREE.Mesh>(null!);
  const starsRef = useRef<THREE.Points>(null!);
  const starsMat = useRef<THREE.PointsMaterial>(null!);
  const moonRef = useRef<THREE.Mesh>(null!);
  const sunDiscRef = useRef<THREE.Mesh>(null!);
  const cloudsRef = useRef<THREE.InstancedMesh>(null!);
  const cloudMat = useRef<THREE.MeshBasicMaterial>(null!);
  const rainRef = useRef<THREE.Points>(null!);
  const mistRef = useRef<THREE.Points>(null!);
  const foamRef = useRef<THREE.Mesh>(null!);
  const clockTimer = useRef(0);
  const tmp = useMemo(() => ({
    sunDir: new THREE.Vector3(), tmpVec: new THREE.Vector3(), moonVec: new THREE.Vector3(), colA: new THREE.Color(), colB: new THREE.Color(), colC: new THREE.Color(),
    dummy: new THREE.Object3D(), fog: new THREE.Fog('#bfe3ee', 80, 320),
  }), []);

  const skyMat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { topColor: { value: new THREE.Color('#3f8fd2') }, horizonColor: { value: new THREE.Color('#bfe3ee') }, haze: { value: 0.5 } },
  }), []);

  const waterMat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: waterVert, fragmentShader: waterFrag, transparent: true, depthWrite: false, fog: false,
    uniforms: {
      uTime: { value: 0 }, uDeep: { value: new THREE.Color('#1a6d8d') }, uShallow: { value: new THREE.Color('#63c2cf') }, uOpacity: { value: 0.86 },
    },
  }), []);

  const fallsMat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: fallsFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    uniforms: { uTime: { value: 0 } },
  }), []);

  const starsGeo = useMemo(() => {
    const rng = mulberry32(4242);
    const pos: number[] = [];
    for (let i = 0; i < 900; i++) {
      const a = rng() * Math.PI * 2, e = Math.acos(rng() * 0.92);
      const r = 700;
      pos.push(Math.cos(a) * Math.sin(e) * r, Math.cos(e) * r, Math.sin(a) * Math.sin(e) * r);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  }, []);

  const cloudData = useMemo(() => {
    const rng = mulberry32(777);
    const arr: { x: number; y: number; z: number; sx: number; sy: number; sz: number }[] = [];
    for (let c = 0; c < 22; c++) {
      const cx = (rng() - 0.5) * 620, cz = (rng() - 0.5) * 620, cy = 78 + rng() * 42;
      const puffs = 3 + Math.floor(rng() * 4);
      for (let p = 0; p < puffs; p++) {
        arr.push({
          x: cx + (rng() - 0.5) * 30, y: cy + (rng() - 0.5) * 4.5, z: cz + (rng() - 0.5) * 15,
          sx: 6.5 + rng() * 9, sy: 3.4 + rng() * 2.8, sz: 4.5 + rng() * 5.5,
        });
      }
    }
    return arr;
  }, []);

  const rainGeo = useMemo(() => {
    const rng = mulberry32(31);
    const pos = new Float32Array(1400 * 3);
    for (let i = 0; i < 1400; i++) {
      pos[i * 3] = (rng() - 0.5) * 70;
      pos[i * 3 + 1] = rng() * 34;
      pos[i * 3 + 2] = (rng() - 0.5) * 70;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);

  const mistGeo = useMemo(() => {
    const rng = mulberry32(97);
    const pos = new Float32Array(70 * 3);
    for (let i = 0; i < 70; i++) {
      pos[i * 3] = WATERFALL.x + (rng() - 0.5) * 10;
      pos[i * 3 + 1] = 1 + rng() * 4;
      pos[i * 3 + 2] = WATERFALL.z + 12 + rng() * 4;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);

  const streamGeo = useMemo(() => ribbonGeometry(world,
    [{ x: WATERFALL.x, z: -138 }, { x: WATERFALL.x + 2, z: -122 }, { x: LAKE.x + 2, z: -104 }, { x: LAKE.x, z: -88 }],
    4.2, (x, z) => Math.max(world.heightAt(x, z) + 0.32, WATER_Y + 0.04)), [world]);
  const upperStreamGeo = useMemo(() => ribbonGeometry(world,
    [{ x: WATERFALL.x - 2, z: -186 }, { x: WATERFALL.x + 1, z: -168 }, { x: WATERFALL.x, z: -150 }],
    4.5, (x, z) => world.heightAt(x, z) + 0.3), [world]);

  useEffect(() => {
    scene.fog = tmp.fog;
    if (sunRef.current && sunTarget.current) sunRef.current.target = sunTarget.current;
    // render the (expensive) shadow pass every 3rd frame instead of every frame
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    return () => { scene.fog = null; };
  }, [scene, tmp, gl]);

  const palette = useMemo(() => ({
    topDay: new THREE.Color('#3d8fd0'), topNight: new THREE.Color('#060b21'),
    horDay: new THREE.Color('#bfe3ee'), horNight: new THREE.Color('#14213d'),
    dusk: new THREE.Color('#ff9a5c'), sunWarm: new THREE.Color('#ffbe78'), sunNoon: new THREE.Color('#fff3dc'),
    moonCol: new THREE.Color('#8fb0e8'), cloudDay: new THREE.Color('#ffffff'), cloudNight: new THREE.Color('#3a4662'),
  }), []);

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    frameCount.current += 1;
    if (frameCount.current % 3 === 0) gl.shadowMap.needsUpdate = true;
    const store = useGameStore.getState();
    const settings = store.settings;
    const t = state.clock.elapsedTime;

    // ---- time & weather ----
    if (store.mode !== 'paused') {
      LIVE.timeOfDay = (LIVE.timeOfDay + (dt * 24) / DAY_LENGTH * settings.daySpeed) % 24;
      LIVE.weatherTimer -= dt;
      if (LIVE.weatherTimer <= 0) {
        LIVE.weatherTimer = 65 + Math.random() * 60;
        const toRain = LIVE.weather === 'Clear' && Math.random() < 0.42;
        LIVE.weather = toRain ? 'Rain' : 'Clear';
        sound.setRain(toRain);
        if (toRain) store.showToast('Rain rolls over the valley', 'The lake rises a little, and the falls run louder.');
      }
    }
    const hours = LIVE.timeOfDay;
    const theta = ((hours - 6) / 12) * Math.PI;
    const sinE = Math.sin(theta);
    tmp.sunDir.set(Math.cos(theta) * 0.92, sinE, -0.38).normalize();
    const dayF = smoothstep(-0.09, 0.28, sinE);
    LIVE.dayFactor = THREE.MathUtils.damp(LIVE.dayFactor, dayF, 2, dt);
    const duskF = clamp(1 - Math.abs(sinE) * 3.2, 0, 1) * (sinE > -0.25 ? 1 : 0.4);

    // ---- sky, fog, lights ----
    tmp.colA.copy(palette.topNight).lerp(palette.topDay, LIVE.dayFactor);
    tmp.colB.copy(palette.horNight).lerp(palette.horDay, LIVE.dayFactor).lerp(palette.dusk, duskF * 0.55 * (LIVE.weather === 'Rain' ? 0.4 : 1));
    if (LIVE.weather === 'Rain') { tmp.colA.lerp(tmp.colB, 0.45); tmp.colB.lerp(new THREE.Color('#5f7484'), 0.35); }
    (skyMat.uniforms.topColor.value as THREE.Color).copy(tmp.colA);
    (skyMat.uniforms.horizonColor.value as THREE.Color).copy(tmp.colB);
    skyRef.current?.position.copy(camera.position);
    starsRef.current?.position.copy(camera.position);
    if (starsMat.current) starsMat.current.opacity = clamp(1 - LIVE.dayFactor * 1.6, 0, 1) * (LIVE.weather === 'Rain' ? 0.15 : 0.95);

    tmp.fog.color.copy(tmp.colB);
    tmp.fog.far = settings.renderDistance * 1.55 * (LIVE.weather === 'Rain' ? 0.5 : 1);
    tmp.fog.near = tmp.fog.far * 0.3;

    const pp = LIVE.playerPos;
    const sunUp = sinE > -0.12;
    const lightDir = sunUp ? tmp.sunDir : tmp.tmpVec.set(-tmp.sunDir.x, Math.max(0.35, -tmp.sunDir.y), -tmp.sunDir.z).normalize();
    if (sunRef.current) {
      const L = sunRef.current;
      L.position.set(pp.x + lightDir.x * 150, pp.y + lightDir.y * 150 + 20, pp.z + lightDir.z * 150);
      L.intensity = sunUp
        ? clamp(sinE * 2.6, 0.06, 1) * 2.7 * (LIVE.weather === 'Rain' ? 0.35 : 1)
        : 0.35;
      L.color.copy(sunUp ? palette.sunWarm.clone().lerp(palette.sunNoon, clamp(sinE * 1.6, 0, 1)) : palette.moonCol);
      if (sunTarget.current) sunTarget.current.position.set(pp.x, pp.y, pp.z);
    }
    if (hemiRef.current) {
      hemiRef.current.intensity = 0.22 + LIVE.dayFactor * 0.85 * (LIVE.weather === 'Rain' ? 0.55 : 1);
      hemiRef.current.color.copy(tmp.colA).lerp(new THREE.Color('#ffffff'), 0.45);
    }
    if (ambRef.current) ambRef.current.intensity = 0.08 + LIVE.dayFactor * 0.16;

    // sun disc + moon follow camera-centered sky
    if (sunDiscRef.current) {
      sunDiscRef.current.position.set(camera.position.x + tmp.sunDir.x * 680, camera.position.y + tmp.sunDir.y * 680, camera.position.z + tmp.sunDir.z * 680);
      (sunDiscRef.current.material as THREE.MeshBasicMaterial).color.copy(palette.sunWarm).lerp(new THREE.Color('#ffffff'), clamp(sinE * 1.5, 0, 1));
      sunDiscRef.current.visible = sinE > -0.06;
    }
    if (moonRef.current) {
      const md = tmp.moonVec.set(-tmp.sunDir.x, Math.max(0.25, -tmp.sunDir.y), -tmp.sunDir.z).normalize();
      moonRef.current.position.set(camera.position.x + md.x * 660, camera.position.y + md.y * 660, camera.position.z + md.z * 660);
      moonRef.current.visible = LIVE.dayFactor < 0.5;
    }

    // ---- clouds drift ----
    if (cloudsRef.current) {
      const drift = t * 1.6;
      cloudData.forEach((c, i) => {
        let x = ((c.x + drift + 340) % 680) - 340;
        tmp.dummy.position.set(x, c.y, c.z);
        tmp.dummy.scale.set(c.sx, c.sy, c.sz);
        tmp.dummy.rotation.set(0, 0, 0);
        tmp.dummy.updateMatrix();
        cloudsRef.current.setMatrixAt(i, tmp.dummy.matrix);
      });
      cloudsRef.current.instanceMatrix.needsUpdate = true;
      if (cloudMat.current) {
        cloudMat.current.color.copy(palette.cloudNight).lerp(palette.cloudDay, LIVE.dayFactor);
        if (LIVE.weather === 'Rain') cloudMat.current.color.lerp(new THREE.Color('#6d7f8e'), 0.55);
        cloudMat.current.opacity = LIVE.weather === 'Rain' ? 0.96 : 0.82;
      }
    }

    // ---- rain around camera ----
    const raining = LIVE.weather === 'Rain';
    if (rainRef.current) {
      rainRef.current.visible = raining && store.mode !== 'menu';
      if (raining) {
        rainRef.current.position.set(pp.x, pp.y, pp.z);
        const arr = (rainGeo.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
        for (let i = 0; i < arr.length; i += 3) {
          arr[i + 1] -= 26 * dt;
          arr[i] += 2.2 * dt;
          if (arr[i + 1] < 0) { arr[i + 1] = 30 + Math.random() * 5; arr[i] = (Math.random() - 0.5) * 70; arr[i + 2] = (Math.random() - 0.5) * 70; }
        }
        rainGeo.getAttribute('position').needsUpdate = true;
      }
    }

    // ---- water + falls animation ----
    waterMat.uniforms.uTime.value = t;
    fallsMat.uniforms.uTime.value = t;
    if (foamRef.current) {
      const s = 1 + Math.sin(t * 2.2) * 0.12;
      foamRef.current.scale.set(s, 1, s);
    }
    if (mistRef.current) {
      const arr = (mistGeo.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] += dt * 0.9;
        arr[i] += Math.sin(t * 2 + i) * dt * 0.4;
        if (arr[i + 1] > 6.5) arr[i + 1] = 1.1;
      }
      mistGeo.getAttribute('position').needsUpdate = true;
    }

    // ---- HUD clock at 2Hz ----
    clockTimer.current -= dt;
    if (clockTimer.current <= 0) {
      clockTimer.current = 0.5;
      store.setClock(hours, LIVE.weather);
    }
    void lerp;
  });

  const shadowSize = useGameStore((s) => s.settings.shadowSize);
  const shadowsOn = useGameStore((s) => s.settings.shadows);

  return (
    <group>
      <mesh ref={skyRef} material={skyMat} renderOrder={-10}>
        <sphereGeometry args={[780, 24, 14]} />
      </mesh>
      <points ref={starsRef} geometry={starsGeo}>
        <pointsMaterial ref={starsMat} size={1.6} sizeAttenuation={false} color="#dfe9ff" transparent opacity={0} fog={false} depthWrite={false} />
      </points>
      <mesh ref={sunDiscRef}>
        <sphereGeometry args={[17, 16, 12]} />
        <meshBasicMaterial color="#ffdf9e" fog={false} />
      </mesh>
      <mesh ref={moonRef}>
        <sphereGeometry args={[13, 16, 12]} />
        <meshBasicMaterial color="#e6edf8" fog={false} />
      </mesh>

      <directionalLight
        ref={sunRef}
        castShadow={shadowsOn}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-95} shadow-camera-right={95}
        shadow-camera-top={95} shadow-camera-bottom={-95}
        shadow-camera-near={10} shadow-camera-far={380}
        shadow-bias={-0.0004} shadow-normalBias={0.6}
      />
      <object3D ref={sunTarget} />
      <hemisphereLight ref={hemiRef} args={['#bcd9ee', '#5d7050', 0.9]} />
      <ambientLight ref={ambRef} intensity={0.18} />

      {/* clouds */}
      <instancedMesh ref={cloudsRef} args={[undefined, undefined, cloudData.length]} frustumCulled={false}>
        <icosahedronGeometry args={[1, 1]} />
        <meshBasicMaterial ref={cloudMat} transparent opacity={0.8} fog={false} depthWrite={false} />
      </instancedMesh>

      {/* lake + pond */}
      <mesh material={waterMat} position={[LAKE.x, WATER_Y, LAKE.z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <circleGeometry args={[62, 48]} />
      </mesh>
      <mesh material={waterMat} position={[POND.x, 0.82, POND.z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <circleGeometry args={[17, 32]} />
      </mesh>
      <mesh material={waterMat} geometry={streamGeo} renderOrder={2} />
      <mesh material={waterMat} geometry={upperStreamGeo} renderOrder={2} />

      {/* waterfall */}
      <mesh material={fallsMat} position={[WATERFALL.x, 7.6, WATERFALL.z + 17]} renderOrder={3}>
        <planeGeometry args={[9, 13.4, 1, 1]} />
      </mesh>
      <mesh ref={foamRef} position={[WATERFALL.x, WATER_Y + 0.12, WATERFALL.z + 17]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4}>
        <ringGeometry args={[2.2, 5.2, 24]} />
        <meshBasicMaterial color="#eaf7fb" transparent opacity={0.5} depthWrite={false} />
      </mesh>
      <points ref={mistRef} geometry={mistGeo}>
        <pointsMaterial size={2.1} color="#eef7fa" transparent opacity={0.32} depthWrite={false} sizeAttenuation />
      </points>

      {/* rain */}
      <points ref={rainRef} geometry={rainGeo}>
        <lineBasicMaterial color="#bcd8ee" transparent opacity={0.5} />
        <pointsMaterial size={0.32} color="#bcd8ee" transparent opacity={0.55} depthWrite={false} sizeAttenuation />
      </points>
    </group>
  );
}
