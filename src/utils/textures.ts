import * as THREE from 'three';
import { mulberry32 } from './noise';

const cache = new Map<string, THREE.Texture>();

function canvasTexture(key: string, size: number, draw: (ctx: CanvasRenderingContext2D, s: number, rng: () => number) => void, repeat = 1) {
  const cached = cache.get(key);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  draw(ctx, size, mulberry32(key.length * 7919 + size));
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

function shade(hex: string, amt: number) {
  const col = new THREE.Color(hex);
  col.offsetHSL(0, 0, amt);
  return '#' + col.getHexString();
}

export function detailTexture() {
  return canvasTexture('detail', 256, (ctx, s, rng) => {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 9000; i++) {
      const g = 225 + Math.floor(rng() * 30);
      ctx.fillStyle = `rgb(${g},${g},${g})`;
      ctx.fillRect(rng() * s, rng() * s, 2, 2);
    }
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = rng() < 0.5 ? 'rgba(120,120,110,0.07)' : 'rgba(90,100,80,0.06)';
      ctx.beginPath(); ctx.arc(rng() * s, rng() * s, 1.5 + rng() * 4.5, 0, 7); ctx.fill();
    }
  }, 90);
}

export function groundTexture() {
  return canvasTexture('ground', 256, (ctx, s, rng) => {
    ctx.fillStyle = '#b8a888'; ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 140; i++) {
      const tones = ['#a89878', '#c9b995', '#9c8a6c', '#c2b096'];
      ctx.fillStyle = tones[Math.floor(rng() * tones.length)];
      ctx.beginPath();
      ctx.ellipse(rng() * s, rng() * s, 4 + rng() * 12, 3 + rng() * 8, rng() * 3, 0, 7);
      ctx.fill();
    }
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rng() < 0.5 ? 'rgba(90,80,60,0.35)' : 'rgba(230,220,195,0.4)';
      ctx.fillRect(rng() * s, rng() * s, 2, 2);
    }
  }, 60);
}

export function roadTexture(kind: 'path' | 'road' | 'trail') {
  return canvasTexture('road-' + kind, 256, (ctx, s, rng) => {
    ctx.fillStyle = kind === 'road' ? '#8d8578' : '#b59a72';
    ctx.fillRect(0, 0, s, s);
    // cobble / pebble field
    for (let i = 0; i < 240; i++) {
      const base = kind === 'road' ? ['#9b9487', '#7e776a', '#a8a193', '#8a8478'] : ['#c2a97f', '#a98f66', '#cbb48c', '#9c8464'];
      ctx.fillStyle = base[Math.floor(rng() * base.length)];
      ctx.beginPath();
      ctx.ellipse(rng() * s, rng() * s, 5 + rng() * 13, 4 + rng() * 9, rng() * 3, 0, 7);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.beginPath();
      ctx.ellipse(rng() * s, rng() * s, 3 + rng() * 6, 2 + rng() * 4, 0, 0, 7);
      ctx.fill();
    }
    // wheel ruts on dirt paths
    if (kind !== 'road') {
      ctx.strokeStyle = 'rgba(110,90,60,0.35)';
      ctx.lineWidth = 7;
      for (const x of [s * 0.3, s * 0.7]) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + (rng() - 0.5) * 9, s); ctx.stroke();
      }
    }
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = 'rgba(70,60,45,0.3)';
      ctx.fillRect(rng() * s, rng() * s, 2, 2);
    }
  }, 1);
}

export function shingleTexture(color: string) {
  return canvasTexture('shingle-' + color, 256, (ctx, s, rng) => {
    ctx.fillStyle = shade(color, -0.12); ctx.fillRect(0, 0, s, s);
    const rowH = 26, w = 42;
    for (let y = 0, row = 0; y < s + rowH; y += rowH, row++) {
      for (let x = -w; x < s + w; x += w) {
        const off = row % 2 ? w / 2 : 0;
        ctx.fillStyle = shade(color, (rng() - 0.5) * 0.09);
        ctx.beginPath();
        ctx.arc(x + off + w / 2, y + rowH * 0.42, w / 2, Math.PI, 0);
        ctx.lineTo(x + off + w, y + rowH); ctx.lineTo(x + off, y + rowH); ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2; ctx.stroke();
      }
    }
  }, 2);
}

export function plankTexture(color: string) {
  return canvasTexture('plank-' + color, 256, (ctx, s, rng) => {
    ctx.fillStyle = color; ctx.fillRect(0, 0, s, s);
    const ph = 32;
    for (let y = 0; y < s; y += ph) {
      ctx.fillStyle = shade(color, (rng() - 0.5) * 0.07);
      ctx.fillRect(0, y, s, ph - 2);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(0, y + ph - 2, s, 2);
      for (let i = 0; i < 12; i++) {
        ctx.strokeStyle = 'rgba(80,55,30,0.16)';
        ctx.lineWidth = 1;
        const yy = y + 4 + rng() * (ph - 9);
        ctx.beginPath(); ctx.moveTo(0, yy);
        ctx.bezierCurveTo(s * 0.3, yy + rng() * 3 - 1.5, s * 0.7, yy + rng() * 3 - 1.5, s, yy);
        ctx.stroke();
      }
    }
  }, 1);
}

export function stoneTexture() {
  return canvasTexture('stone', 256, (ctx, s, rng) => {
    ctx.fillStyle = '#6f6a60'; ctx.fillRect(0, 0, s, s);
    const tones = ['#8d877b', '#7c766a', '#9a9488', '#857f72', '#948e80'];
    let y = 0;
    while (y < s) {
      const rh = 26 + rng() * 14;
      let x = -rng() * 30;
      while (x < s) {
        const w = 42 + rng() * 46;
        ctx.fillStyle = tones[Math.floor(rng() * tones.length)];
        ctx.beginPath();
        ctx.roundRect(x + 3, y + 3, w - 6, rh - 6, 7);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.09)';
        ctx.fillRect(x + 8, y + 6, w - 20, 5);
        x += w;
      }
      y += rh;
    }
  }, 2);
}

export function stripedTexture(c1: string, c2: string) {
  return canvasTexture('stripes-' + c1 + c2, 128, (ctx, s) => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? c1 : c2;
      ctx.fillRect((s / 8) * i, 0, s / 8, s);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    for (let i = 0; i < 200; i++) ctx.fillRect(Math.random() * s, Math.random() * s, 2, 2);
  }, 1);
}

export function signTexture(title: string, lines: string[]) {
  const key = 'sign-' + title;
  const cached = cache.get(key);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 320;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b28c5c'; ctx.fillRect(0, 0, 512, 320);
  // planks
  for (let y = 0; y < 320; y += 64) {
    ctx.fillStyle = `rgba(0,0,0,${0.05 + (y / 320) * 0.05})`;
    ctx.fillRect(0, y, 512, 3);
  }
  ctx.strokeStyle = '#5d4225'; ctx.lineWidth = 14; ctx.strokeRect(7, 7, 498, 306);
  ctx.fillStyle = '#241605';
  ctx.textAlign = 'center';
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText(title, 256, 78);
  ctx.fillRect(120, 96, 272, 4);
  ctx.font = '27px Georgia, serif';
  lines.forEach((line, i) => ctx.fillText(line, 256, 150 + i * 42));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function grassBladeTexture() {
  return canvasTexture('grass-blades', 128, (ctx, s, rng) => {
    ctx.clearRect(0, 0, s, s);
    for (let i = 0; i < 22; i++) {
      const x = 6 + rng() * (s - 12);
      const h = s * (0.55 + rng() * 0.45);
      const lean = (rng() - 0.5) * 44;
      const w = 2.2 + rng() * 2.4;
      const shade = 205 + Math.floor(rng() * 50);
      ctx.fillStyle = `rgb(${shade - 30},${shade},${shade - 46})`;
      ctx.beginPath();
      ctx.moveTo(x - w, s);
      ctx.quadraticCurveTo(x - w * 0.3, s - h * 0.55, x + lean, s - h);
      ctx.quadraticCurveTo(x + w * 0.3, s - h * 0.55, x + w, s);
      ctx.closePath();
      ctx.fill();
    }
  }, 1);
}

export function wrapText(text: string, maxChars = 34): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > maxChars) { lines.push(line.trim()); line = w; }
    else line += ' ' + w;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}
