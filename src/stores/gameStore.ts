import { create } from 'zustand';

export interface Settings {
  quality: 'high' | 'medium' | 'low';
  shadows: boolean;
  shadowSize: number;
  renderDistance: number;
  sensitivity: number;
  volume: number;
  cameraMode: 'third' | 'first';
  invertY: boolean;
  daySpeed: number;
  fov: number;
  adaptiveResolution: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  quality: 'medium', shadows: true, shadowSize: 1024, renderDistance: 270,
  sensitivity: 1, volume: 0.7, cameraMode: 'third', invertY: false,
  daySpeed: 1, fov: 60, adaptiveResolution: true,
};

export const PERFORMANCE_PRESETS: Record<string, Partial<Settings>> = {
  performance: { quality: 'low', shadows: false, shadowSize: 512, renderDistance: 180, adaptiveResolution: true },
  balanced: { quality: 'medium', shadows: true, shadowSize: 1024, renderDistance: 270, adaptiveResolution: true },
  quality: { quality: 'high', shadows: true, shadowSize: 2048, renderDistance: 380, adaptiveResolution: false },
};

const SETTINGS_KEY = 'aethervale-settings-v1';
export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return { ...DEFAULT_SETTINGS };
}
export function persistSettings(s: Settings) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export interface SaveData {
  seed: number;
  x: number; y: number; z: number;
  timeOfDay: number;
  collected: string[];
  visited: string[];
  savedAt: number;
}
export const SAVE_KEY = 'aethervale-save-v1';
export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return JSON.parse(raw) as SaveData;
  } catch { /* ignore */ }
  return null;
}
export function writeSave(s: SaveData) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export type GameMode = 'menu' | 'playing' | 'paused';
export interface Dialogue { speaker: string; role?: string; text: string; color?: string }
export interface Toast { id: number; title: string; text?: string }

interface GameState {
  mode: GameMode;
  settings: Settings;
  seed: number;
  runId: number;
  collected: string[];
  visited: string[];
  toast: Toast | null;
  dialogue: Dialogue | null;
  prompt: { id: string; label: string } | null;
  clockHours: number;
  weather: string;
  hasSave: boolean;
  setMode: (m: GameMode) => void;
  setSettings: (s: Partial<Settings>) => void;
  startRun: (seed: number, restore?: Partial<SaveData>) => void;
  addCollected: (id: string) => void;
  addVisited: (z: string) => void;
  showToast: (title: string, text?: string) => void;
  clearToast: (id: number) => void;
  setDialogue: (d: Dialogue | null) => void;
  setPrompt: (p: { id: string; label: string } | null) => void;
  setClock: (h: number, w: string) => void;
  refreshSaveFlag: () => void;
}

export const useGameStore = create<GameState>((set, get) => ({
  mode: 'menu',
  settings: loadSettings(),
  seed: 20261212,
  runId: 0,
  collected: [],
  visited: [],
  toast: null,
  dialogue: null,
  prompt: null,
  clockHours: 9.4,
  weather: 'Clear',
  hasSave: !!loadSave(),
  setMode: (mode) => set({ mode }),
  setSettings: (s) => {
    const next = { ...get().settings, ...s };
    persistSettings(next);
    set({ settings: next });
  },
  startRun: (seed, restore) => {
    resetLive();
    if (restore) {
      LIVE.restorePos = { x: restore.x ?? 0, y: restore.y ?? 0, z: restore.z ?? 150 };
      LIVE.timeOfDay = restore.timeOfDay ?? 9.4;
    }
    set((st) => ({
      seed,
      runId: st.runId + 1,
      mode: 'playing',
      collected: restore?.collected ?? [],
      visited: restore?.visited ?? [],
      dialogue: null, prompt: null, toast: null,
    }));
  },
  addCollected: (id) => set((st) => ({ collected: st.collected.includes(id) ? st.collected : [...st.collected, id] })),
  addVisited: (z) => set((st) => ({ visited: st.visited.includes(z) ? st.visited : [...st.visited, z] })),
  showToast: (title, text) => {
    const id = Date.now() + Math.random();
    set({ toast: { id, title, text } });
    window.setTimeout(() => get().clearToast(id), 4200);
  },
  clearToast: (id) => set((st) => (st.toast?.id === id ? { toast: null } : {})),
  setDialogue: (dialogue) => set({ dialogue }),
  setPrompt: (prompt) => {
    const cur = get().prompt;
    if (cur?.id === prompt?.id && cur?.label === prompt?.label) return;
    set({ prompt });
  },
  setClock: (clockHours, weather) => set({ clockHours, weather }),
  refreshSaveFlag: () => set({ hasSave: !!loadSave() }),
}));

/**
 * Mutable per-frame game state. Kept outside React so the render loop never
 * triggers re-renders; HUD elements poll it at UI rates.
 */
export const LIVE = {
  playerPos: { x: 0, y: 0, z: 150 },
  playerYaw: Math.PI, // facing north (-Z) at spawn
  camYaw: 0,
  camPitch: 0.32,
  speed: 0,
  grounded: true,
  airborneVy: 0,
  health: 100,
  stamina: 100,
  sprinting: false,
  timeOfDay: 9.4,
  weather: 'Clear' as string,
  weatherTimer: 70,
  dayFactor: 1, // 0 night .. 1 day
  pointerLocked: false,
  restorePos: null as null | { x: number; y: number; z: number },
  npcPositions: new Map<string, { x: number; y: number; z: number }>(),
  npcReactUntil: new Map<string, number>(),
  npcLineIndex: new Map<string, number>(),
  doorsOpen: new Map<string, boolean>(),
  campfiresLit: new Map<string, boolean>([['village-fire', true], ['lake-fire', false]]),
  currentTargetId: null as string | null,
  touch: { x: 0, y: 0, sprint: false, jump: false, interact: false },
  zone: '',
  menuOrbit: 0,
};

export function resetLive() {
  LIVE.playerPos = { x: 0, y: 0, z: 150 };
  LIVE.playerYaw = Math.PI;
  LIVE.camYaw = 0;
  LIVE.camPitch = 0.32;
  LIVE.speed = 0;
  LIVE.grounded = true;
  LIVE.airborneVy = 0;
  LIVE.health = 100;
  LIVE.stamina = 100;
  LIVE.sprinting = false;
  LIVE.timeOfDay = 9.4;
  LIVE.weather = 'Clear';
  LIVE.weatherTimer = 70;
  LIVE.restorePos = null;
  LIVE.npcPositions.clear();
  LIVE.npcReactUntil.clear();
  LIVE.npcLineIndex.clear();
  LIVE.doorsOpen.clear();
  LIVE.campfiresLit = new Map([['village-fire', true], ['lake-fire', false]]);
  LIVE.currentTargetId = null;
  LIVE.touch = { x: 0, y: 0, sprint: false, jump: false, interact: false };
  LIVE.zone = '';
}
