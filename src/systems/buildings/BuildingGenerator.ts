import * as THREE from 'three';

/** Triangular-prism (gable roof) geometry: ridge along Z, base at y=0. */
export function gableRoofGeometry(w: number, h: number, d: number) {
  const hw = w / 2, hd = d / 2;
  const A = [-hw, 0, -hd], B = [hw, 0, -hd], C = [0, h, -hd];
  const A2 = [-hw, 0, hd], B2 = [hw, 0, hd], C2 = [0, h, hd];
  const tris = [
    A, C, C2, A, C2, A2,       // left slope
    B, B2, C2, B, C2, C,       // right slope
    A, B, C,                   // back gable
    A2, C2, B2,                // front gable
    A, A2, B2, A, B2, B,       // underside
  ];
  const pos: number[] = [];
  for (const v of tris) pos.push(...v);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // simple planar UVs so shingle texture reads correctly
  const uv: number[] = [];
  for (let i = 0; i < pos.length; i += 3) {
    uv.push((pos[i] + hw) / Math.max(w, 0.01) * 3, (pos[i + 1] + Math.abs(pos[i])) / Math.max(Math.hypot(w, h), 0.01) * 2);
  }
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/** Rectangular pyramid (hip roof) geometry: apex centered, base at y=0. */
export function hipRoofGeometry(w: number, h: number, d: number) {
  const hw = w / 2, hd = d / 2;
  const P = [0, h, 0];
  const c = [[-hw, 0, -hd], [hw, 0, -hd], [hw, 0, hd], [-hw, 0, hd]];
  const tris: number[][] = [];
  for (let i = 0; i < 4; i++) tris.push(c[i], c[(i + 1) % 4], P);
  tris.push(c[0], c[2], c[1], c[0], c[3], c[2]);
  const pos: number[] = [];
  for (const v of tris) pos.push(...v);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const uv: number[] = [];
  for (let i = 0; i < pos.length; i += 3) uv.push((pos[i] + hw) / w * 3, (pos[i + 2] + hd) / d * 3);
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

export function seededJitter(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return ((h >>> 0) % 1000) / 1000;
}
