import { useState } from 'react';
import { Play, RotateCcw, Settings as SettingsIcon, Info, Dices, Mountain, TreePine, Waves, Building2, Sparkles, X, MousePointer2, Keyboard } from 'lucide-react';
import { loadSave } from '../../stores/gameStore';

interface Props {
  defaultSeed: number;
  hasSave: boolean;
  onNewGame: (seed: number) => void;
  onContinue: () => void;
  onOpenSettings: () => void;
}

export default function MainMenu({ defaultSeed, hasSave, onNewGame, onContinue, onOpenSettings }: Props) {
  const [seedText, setSeedText] = useState(String(defaultSeed));
  const [about, setAbout] = useState(false);
  const save = hasSave ? loadSave() : null;
  const seedNum = Number.parseInt(seedText.replace(/[^0-9-]/g, ''), 10);
  const validSeed = Number.isFinite(seedNum) && seedNum > 0;

  const randomSeed = () => setSeedText(String(Math.floor(1 + Math.random() * 999999999)));

  return (
    <div className="absolute inset-0 z-30 flex items-stretch justify-between overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-r from-[#081826]/85 via-[#081826]/45 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#081826]/80 to-transparent" />

      <div className="relative flex w-full max-w-xl flex-col justify-center overflow-y-auto px-6 py-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:px-12">
        <div className="animate-fade-up">
          <img src="/logo.png" alt="Aethervale logo — snowy peaks, waterfall lake and a village cottage" className="mb-3.5 h-14 w-14 rounded-[16px] shadow-2xl ring-1 ring-white/30 sm:h-16 sm:w-16" />
          <div className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.3em] text-amber-300">
            <Sparkles size={14} /> Procedural open world
          </div>
          <h1 className="font-display text-5xl leading-[0.95] text-white drop-shadow-lg sm:text-6xl">
            Aether<span className="text-amber-300">vale</span>
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-slate-100/85">
            A living valley generated entirely in code — seeded mountains, a waterfall lake,
            a timber village, wandering villagers and roads that wander with them.
            Every seed grows a different world.
          </p>
        </div>

        <div className="animate-fade-up mt-8 flex max-w-md flex-col gap-2.5" style={{ animationDelay: '0.08s' }}>
          <button
            onClick={() => validSeed && onNewGame(seedNum)}
            disabled={!validSeed}
            className="group flex items-center gap-3 rounded-xl bg-amber-400 px-5 py-3.5 text-left font-bold text-[#231605] shadow-lg shadow-amber-900/40 transition hover:bg-amber-300 disabled:opacity-40"
          >
            <Play size={20} className="transition group-hover:scale-110" />
            <span className="flex-1">
              <span className="block text-base leading-tight">New Game</span>
              <span className="block text-xs font-semibold opacity-70">Generate a fresh valley from the seed below</span>
            </span>
            <span className="rounded-md bg-black/15 px-2 py-0.5 text-[11px] font-bold">ENTER WORLD</span>
          </button>

          <button
            onClick={onContinue}
            disabled={!hasSave}
            className="flex items-center gap-3 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-left font-semibold text-white backdrop-blur-md transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <RotateCcw size={18} />
            <span className="flex-1">
              <span className="block text-[15px] leading-tight">Continue</span>
              <span className="block text-xs font-normal text-white/65">
                {save ? `Saved ${new Date(save.savedAt).toLocaleString()} · seed ${save.seed}` : 'No saved journey yet'}
              </span>
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button onClick={onOpenSettings} className="flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-3 font-semibold text-white backdrop-blur-md transition hover:bg-white/20">
              <SettingsIcon size={17} /> Settings
            </button>
            <button onClick={() => setAbout(true)} className="flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-3 font-semibold text-white backdrop-blur-md transition hover:bg-white/20">
              <Info size={17} /> About
            </button>
          </div>
        </div>

        <div className="animate-fade-up mt-6 max-w-md rounded-xl border border-white/15 bg-black/30 p-3.5 backdrop-blur-md" style={{ animationDelay: '0.16s' }}>
          <label className="mb-2 block text-[11px] font-bold uppercase tracking-widest text-white/60">World seed — same seed, same valley</label>
          <div className="flex gap-2">
            <input
              value={seedText}
              onChange={(e) => setSeedText(e.target.value)}
              inputMode="numeric"
              className="min-w-0 flex-1 rounded-lg border border-white/20 bg-white/10 px-3 py-2 font-mono text-sm font-bold text-white outline-none focus:border-amber-300"
              placeholder="e.g. 20261212"
            />
            <button onClick={randomSeed} className="flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-2 text-sm font-semibold text-white transition hover:bg-white/25" title="Random seed">
              <Dices size={16} /> Random
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[20261212, 12345, 777001, 8675309].map((s) => (
              <button key={s} onClick={() => setSeedText(String(s))} className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold transition ${seedText === String(s) ? 'bg-amber-400 text-black' : 'bg-white/10 text-white/75 hover:bg-white/20'}`}>{s}</button>
            ))}
          </div>
        </div>

        <div className="animate-fade-up mt-6 hidden items-center gap-4 text-xs font-medium text-white/70 sm:flex" style={{ animationDelay: '0.24s' }}>
          <span className="flex items-center gap-1.5"><Keyboard size={14} /> WASD move · Shift sprint · Space jump</span>
          <span className="flex items-center gap-1.5"><MousePointer2 size={14} /> Click world to capture mouse · F camera</span>
        </div>
      </div>

      <div className="relative hidden w-80 flex-col items-end justify-end p-8 lg:flex">
        <div className="animate-fade-up grid grid-cols-2 gap-2.5" style={{ animationDelay: '0.2s' }}>
          {[
            { icon: Mountain, label: 'Seeded ranges', sub: 'Perlin peaks & snowline' },
            { icon: TreePine, label: 'Living biomes', sub: 'Forest · desert · lake' },
            { icon: Building2, label: 'Procedural village', sub: '15 generated buildings' },
            { icon: Waves, label: 'Falls & weather', sub: 'Day-night · rain · wind' },
          ].map(({ icon: Icon, label, sub }) => (
            <div key={label} className="w-36 rounded-xl border border-white/15 bg-black/35 p-3 backdrop-blur-md">
              <Icon size={18} className="mb-1.5 text-amber-300" />
              <div className="text-[13px] font-bold text-white">{label}</div>
              <div className="text-[11px] text-white/60">{sub}</div>
            </div>
          ))}
        </div>
      </div>

      {about && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={() => setAbout(false)}>
          <div className="max-h-[86vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 bg-[#0d1f31] p-6 text-slate-200 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-start justify-between">
              <h2 className="font-display text-2xl text-white">About Aethervale</h2>
              <button onClick={() => setAbout(false)} className="rounded-lg p-1.5 hover:bg-white/10"><X size={18} /></button>
            </div>
            <div className="space-y-3 text-sm leading-relaxed text-slate-300">
              <p>A fully playable, frontend-only 3D open-world exploration game built with React, Three.js and React Three Fiber. On every New Game the entire valley — terrain, lake, waterfall cliff, roads, buildings, vegetation, characters and collectibles — is generated from a single deterministic seed.</p>
              <p><b className="text-white">Explore:</b> follow the trail from spawn into Aethervale Village, then take the lake road north to Silvermere Falls, east to Eastfield forge, or south-east to the desert oasis.</p>
              <p><b className="text-white">Interact (E):</b> talk to seven villagers, open lodge doors, toggle campfires, read signs, and hunt for 14 sun-crystals hidden at landmarks.</p>
              <p><b className="text-white">Controls:</b> WASD / arrows move, mouse (click to capture) orbits the camera, Shift sprint (stamina), Space jump, F toggles first-person, P/Esc pause, E interact. Touch controls appear on mobile.</p>
              <p><b className="text-white">Systems:</b> chunked instanced vegetation with distance culling, procedural articulated characters with gait animation, day–night cycle with weather, synthesized WebAudio ambience (wind, birds, water, rain, footsteps), traffic driving the valley road, and localStorage saves.</p>
              <p className="text-xs text-slate-400">No external assets or APIs — every mesh, texture and sound is generated in code, so the game plays fully offline.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
