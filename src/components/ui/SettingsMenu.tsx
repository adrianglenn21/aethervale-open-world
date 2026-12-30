import { X, Monitor, Volume2, Camera, Sun, RotateCcw, Gauge, Scale, Sparkles } from 'lucide-react';
import { useGameStore, DEFAULT_SETTINGS, PERFORMANCE_PRESETS, type Settings } from '../../stores/gameStore';
import { sound } from '../../systems/audio/SoundEngine';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <span className="text-sm font-medium text-slate-200">{label}</span>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

function Segmented<T extends string>({ options, value, onChange }: { options: { v: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-lg bg-white/8 p-0.5">
      {options.map((o) => (
        <button
          key={o.v}
          onClick={() => onChange(o.v)}
          className={`rounded-md px-2.5 py-1.5 text-xs font-bold transition ${value === o.v ? 'bg-amber-400 text-black' : 'text-slate-300 hover:bg-white/10'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Toggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`relative h-6 w-11 rounded-full transition ${on ? 'bg-amber-400' : 'bg-white/20'}`} aria-label="toggle">
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  );
}

export default function SettingsMenu({ onClose }: { onClose: () => void }) {
  const settings = useGameStore((s) => s.settings);
  const setSettings = useGameStore((s) => s.setSettings);

  const patch = (p: Partial<Settings>) => {
    setSettings(p);
    if (p.volume !== undefined) sound.setVolume(p.volume);
  };

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 bg-[#0c1e30]/95 p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-2xl text-white">Settings</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-white hover:bg-white/10"><X size={19} /></button>
        </div>

        <div className="mb-2.5 grid grid-cols-3 gap-2">
          {[
            { key: 'performance', label: 'Performance', sub: 'Max FPS', icon: Gauge },
            { key: 'balanced', label: 'Balanced', sub: 'Recommended', icon: Scale },
            { key: 'quality', label: 'Quality', sub: 'Prettiest', icon: Sparkles },
          ].map(({ key, label, sub, icon: Icon }) => (
            <button key={key} onClick={() => patch(PERFORMANCE_PRESETS[key])}
              className="flex flex-col items-center gap-0.5 rounded-xl border border-white/15 bg-white/6 px-2 py-3 text-white transition hover:border-amber-300/60 hover:bg-amber-400/15">
              <Icon size={19} className="text-amber-300" />
              <span className="text-sm font-bold leading-tight">{label}</span>
              <span className="text-[10.5px] font-medium text-white/55">{sub}</span>
            </button>
          ))}
        </div>

        <div className="mb-1 flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-amber-300"><Monitor size={14} /> Graphics</div>
        <div className="divide-y divide-white/8">
          <Row label="Adaptive resolution (auto FPS)">
            <Toggle on={settings.adaptiveResolution} onClick={() => patch({ adaptiveResolution: !settings.adaptiveResolution })} />
          </Row>
          <Row label="Quality preset">
            <Segmented value={settings.quality} onChange={(v) => patch({ quality: v, shadowSize: v === 'high' ? 2048 : v === 'medium' ? 1024 : 512, shadows: v !== 'low' ? settings.shadows : false })}
              options={[{ v: 'low', label: 'Low' }, { v: 'medium', label: 'Medium' }, { v: 'high', label: 'High' }]} />
          </Row>
          <Row label="Shadows"><Toggle on={settings.shadows} onClick={() => patch({ shadows: !settings.shadows })} /></Row>
          <Row label="Shadow resolution">
            <Segmented value={String(settings.shadowSize)} onChange={(v) => patch({ shadowSize: Number(v) })}
              options={[{ v: '512', label: '512' }, { v: '1024', label: '1024' }, { v: '2048', label: '2048' }, { v: '4096', label: '4096' }]} />
          </Row>
          <Row label={`Render distance · ${Math.round(settings.renderDistance)}m`}>
            <input type="range" min={150} max={460} step={10} value={settings.renderDistance} onChange={(e) => patch({ renderDistance: Number(e.target.value) })} className="w-44 accent-amber-400" />
          </Row>
          <Row label={`Field of view · ${settings.fov}°`}>
            <input type="range" min={50} max={82} step={1} value={settings.fov} onChange={(e) => patch({ fov: Number(e.target.value) })} className="w-44 accent-amber-400" />
          </Row>
        </div>

        <div className="mb-1 mt-5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-amber-300"><Camera size={14} /> Camera & controls</div>
        <div className="divide-y divide-white/8">
          <Row label="Camera mode">
            <Segmented value={settings.cameraMode} onChange={(v) => patch({ cameraMode: v })}
              options={[{ v: 'third', label: 'Third-person' }, { v: 'first', label: 'First-person' }]} />
          </Row>
          <Row label={`Mouse sensitivity · ${settings.sensitivity.toFixed(2)}`}>
            <input type="range" min={0.4} max={2.2} step={0.05} value={settings.sensitivity} onChange={(e) => patch({ sensitivity: Number(e.target.value) })} className="w-44 accent-amber-400" />
          </Row>
          <Row label="Invert Y"><Toggle on={settings.invertY} onClick={() => patch({ invertY: !settings.invertY })} /></Row>
        </div>

        <div className="mb-1 mt-5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-amber-300"><Volume2 size={14} /> Audio</div>
        <div className="divide-y divide-white/8">
          <Row label={`Volume · ${Math.round(settings.volume * 100)}%`}>
            <input type="range" min={0} max={1} step={0.05} value={settings.volume} onChange={(e) => patch({ volume: Number(e.target.value) })} className="w-44 accent-amber-400" />
          </Row>
        </div>

        <div className="mb-1 mt-5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-amber-300"><Sun size={14} /> World</div>
        <div className="divide-y divide-white/8">
          <Row label="Day length">
            <Segmented value={String(settings.daySpeed)} onChange={(v) => patch({ daySpeed: Number(v) })}
              options={[{ v: '0.5', label: 'Relaxed' }, { v: '1', label: 'Standard' }, { v: '2', label: 'Brisk' }, { v: '4', label: 'Rapid' }]} />
          </Row>
        </div>

        <button
          onClick={() => { setSettings({ ...DEFAULT_SETTINGS }); sound.setVolume(DEFAULT_SETTINGS.volume); }}
          className="mt-5 flex items-center gap-2 rounded-lg border border-white/20 px-3.5 py-2 text-sm font-semibold text-slate-200 transition hover:bg-white/10"
        >
          <RotateCcw size={15} /> Reset defaults
        </button>
        <p className="mt-3 text-xs text-slate-400">Graphics changes (shadows / quality) re-render the scene. Everything is stored locally in your browser.</p>
      </div>
    </div>
  );
}
