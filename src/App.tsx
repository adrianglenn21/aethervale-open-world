import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Sprout } from 'lucide-react';
import GameCanvas from './components/game/GameCanvas';
import MainMenu from './components/ui/MainMenu';
import HUD from './components/ui/HUD';
import PauseMenu from './components/ui/PauseMenu';
import SettingsMenu from './components/ui/SettingsMenu';
import { generateWorld } from './systems/world/WorldGenerator';
import { LIVE, loadSave, useGameStore, writeSave } from './stores/gameStore';
import { sound } from './systems/audio/SoundEngine';

export default function App() {
  const mode = useGameStore((s) => s.mode);
  const seed = useGameStore((s) => s.seed);
  const settings = useGameStore((s) => s.settings);
  const hasSave = useGameStore((s) => s.hasSave);
  const [showSettings, setShowSettings] = useState(false);
  const [generating, setGenerating] = useState(false);
  const genTimer = useRef<number | undefined>(undefined);

  // deterministic world from seed (regenerates only when the seed changes)
  const world = useMemo(() => generateWorld(seed), [seed]);

  // ---- audio bootstrap on first gesture ----
  useEffect(() => {
    const boot = () => { sound.ensure(); sound.setVolume(useGameStore.getState().settings.volume); };
    window.addEventListener('pointerdown', boot);
    window.addEventListener('keydown', boot);
    return () => { window.removeEventListener('pointerdown', boot); window.removeEventListener('keydown', boot); };
  }, []);

  // ---- save helpers ----
  const saveNow = useCallback((silent = false) => {
    const st = useGameStore.getState();
    writeSave({
      seed: st.seed,
      x: LIVE.playerPos.x, y: LIVE.playerPos.y, z: LIVE.playerPos.z,
      timeOfDay: LIVE.timeOfDay,
      collected: st.collected, visited: st.visited,
      savedAt: Date.now(),
    });
    st.refreshSaveFlag();
    if (!silent) st.showToast('Game saved', 'Your journey is stored in this browser.');
  }, []);

  // autosave every 18s while playing
  useEffect(() => {
    if (mode !== 'playing') return;
    const id = window.setInterval(() => saveNow(true), 18000);
    return () => window.clearInterval(id);
  }, [mode, saveNow]);

  // ---- pause handling ----
  const pauseGame = useCallback(() => {
    const st = useGameStore.getState();
    if (st.mode !== 'playing') return;
    st.setMode('paused');
    saveNow(true);
    sound.setWater(0);
    if (document.pointerLockElement) document.exitPointerLock();
  }, [saveNow]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const st = useGameStore.getState();
      if (e.code === 'KeyP') {
        if (st.mode === 'playing') pauseGame();
        else if (st.mode === 'paused') resumeGame();
      }
    };
    window.addEventListener('keydown', kd);
    return () => window.removeEventListener('keydown', kd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pauseGame]);

  const resumeGame = useCallback(() => {
    useGameStore.getState().setMode('playing');
    sound.ensure();
    try {
      const canvas = document.querySelector('canvas');
      const p = canvas?.requestPointerLock() as unknown as Promise<void> | undefined;
      if (p?.catch) p.catch(() => undefined);
    } catch { /* drag fallback remains available */ }
  }, []);

  const startWithSeed = useCallback((newSeed: number, restore?: Parameters<ReturnType<typeof useGameStore.getState>['startRun']>[1]) => {
    setGenerating(true);
    // let the "generating" overlay paint before the synchronous world build
    genTimer.current = window.setTimeout(() => {
      useGameStore.getState().startRun(newSeed, restore);
      sound.ensure();
      setGenerating(false);
      if (!restore) {
        window.setTimeout(() => useGameStore.getState().showToast('Welcome to Aethervale', 'Follow the trail north into the village. Press E to talk and explore.'), 700);
      }
    }, 60);
  }, []);

  const handleNewGame = (newSeed: number) => startWithSeed(newSeed);
  const handleContinue = () => {
    const save = loadSave();
    if (save) startWithSeed(save.seed, save);
  };
  const handleQuit = () => {
    saveNow(true);
    sound.setWater(0); sound.setRain(false);
    if (document.pointerLockElement) document.exitPointerLock();
    useGameStore.getState().setMode('menu');
  };

  const canvasKey = `${seed}-${settings.quality}-${settings.shadowSize}-${settings.shadows ? 'sh' : 'nosh'}`;

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#081826]">
      <div key={canvasKey} className="absolute inset-0">
        <GameCanvas world={world} />
      </div>

      {/* soft cinematic vignette above the 3D view */}
      <div className="pointer-events-none absolute inset-0 z-10" style={{ background: 'radial-gradient(ellipse at center, transparent 72%, rgba(4,12,22,0.28) 100%)' }} />

      {(mode === 'playing' || mode === 'paused') && <HUD world={world} onPause={pauseGame} onOpenSettings={() => setShowSettings(true)} />}

      {mode === 'menu' && !generating && (
        <MainMenu
          defaultSeed={seed}
          hasSave={hasSave}
          onNewGame={handleNewGame}
          onContinue={handleContinue}
          onOpenSettings={() => setShowSettings(true)}
        />
      )}

      {mode === 'paused' && !showSettings && (
        <PauseMenu
          seed={seed}
          onResume={resumeGame}
          onSave={() => saveNow(false)}
          onOpenSettings={() => setShowSettings(true)}
          onQuit={handleQuit}
        />
      )}

      {showSettings && <SettingsMenu onClose={() => setShowSettings(false)} />}

      {generating && (
        <div className="absolute inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-[#081826]">
          <Loader2 size={42} className="animate-spin-slow text-amber-300" />
          <div className="flex items-center gap-2 font-display text-xl text-white"><Sprout size={20} className="text-emerald-300" /> Growing your valley…</div>
          <p className="max-w-xs text-center text-sm text-white/60">Raising mountains, carving the lake, planting forests and timber-framing the village from the seed.</p>
        </div>
      )}
    </div>
  );
}
