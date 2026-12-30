import { Play, Save, Settings as SettingsIcon, Home } from 'lucide-react';
import { LIVE } from '../../stores/gameStore';

interface Props {
  seed: number;
  onResume: () => void;
  onSave: () => void;
  onOpenSettings: () => void;
  onQuit: () => void;
}

export default function PauseMenu({ seed, onResume, onSave, onOpenSettings, onQuit }: Props) {
  const hh = Math.floor(LIVE.timeOfDay);
  const mm = Math.floor((LIVE.timeOfDay - hh) * 60);
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#050f1c]/60 backdrop-blur-[3px]">
      <div className="animate-fade-up w-[min(360px,92vw)] rounded-2xl border border-white/15 bg-[#0c1e30]/95 p-6 shadow-2xl">
        <h2 className="font-display text-3xl text-white">Paused</h2>
        <p className="mb-5 mt-1 text-xs font-medium text-white/55">
          Seed {seed} · {String(hh).padStart(2, '0')}:{String(mm).padStart(2, '0')} · X {Math.round(LIVE.playerPos.x)}, Z {Math.round(LIVE.playerPos.z)}
        </p>
        <div className="flex flex-col gap-2">
          <button onClick={onResume} className="flex items-center gap-3 rounded-xl bg-amber-400 px-4 py-3 font-bold text-[#231605] transition hover:bg-amber-300">
            <Play size={18} /> Resume journey
          </button>
          <button onClick={onSave} className="flex items-center gap-3 rounded-xl border border-white/20 bg-white/8 px-4 py-3 font-semibold text-white transition hover:bg-white/15">
            <Save size={17} /> Save game
            <span className="ml-auto text-[11px] font-normal text-white/50">localStorage</span>
          </button>
          <button onClick={onOpenSettings} className="flex items-center gap-3 rounded-xl border border-white/20 bg-white/8 px-4 py-3 font-semibold text-white transition hover:bg-white/15">
            <SettingsIcon size={17} /> Settings
          </button>
          <button onClick={onQuit} className="flex items-center gap-3 rounded-xl border border-white/20 bg-white/8 px-4 py-3 font-semibold text-white transition hover:bg-white/15">
            <Home size={17} /> Return to main menu
          </button>
        </div>
        <p className="mt-4 text-center text-[11px] text-white/40">Autosaves while you play · Esc / P resumes</p>
      </div>
    </div>
  );
}
