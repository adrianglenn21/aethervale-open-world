import { useEffect, useRef, useState } from 'react';
import {
  Heart, Zap, Clock3, Sun, Moon, CloudRain, CloudSun, Gem, MapPin, Compass,
  ChevronDown, X, Pause, ArrowBigUp, Hand, Footprints, Sparkles, Gauge, Settings2,
} from 'lucide-react';
import type { WorldData } from '../../types/game';
import { LIVE, useGameStore } from '../../stores/gameStore';
import { performInteraction } from '../game/InteractionSystem';
import MiniMap from './MiniMap';

interface Snap {
  x: number; z: number; health: number; stamina: number; yaw: number; locked: boolean; zone: string; speed: number;
}

const ZONE_LABELS: Record<string, string> = {
  village: 'Aethervale Village', lake: 'Silvermere Lake', waterfall: 'Silvermere Falls',
  eastfield: 'Eastfield', desert: 'Sunbaked Basin', peaks: 'The High Peaks', forest: 'Whisperwood',
};

function zoneLabel(x: number, z: number) {
  if (Math.hypot(x - 24, z - 48) < 42) return 'Aethervale Village';
  if (Math.hypot(x + 15, z + 95) < 66) return 'Silvermere Lake';
  if (Math.hypot(x + 18, z + 142) < 46) return 'Silvermere Falls';
  if (Math.hypot(x - 112, z - 44) < 44) return 'Eastfield';
  if (x > 88 && z > 88) return 'Sunbaked Basin';
  if (Math.hypot(x + 96, z + 62) < 48) return 'Whisperwood';
  return 'Aethervale Valley';
}

const OBJECTIVES: { id: string; label: string }[] = [
  { id: 'village', label: 'Reach Aethervale Village' },
  { id: 'lake', label: 'Discover Silvermere Lake' },
  { id: 'waterfall', label: 'Hike to Silvermere Falls' },
  { id: 'eastfield', label: 'Visit Eastfield & the forge' },
  { id: 'desert', label: 'Cross the Sunbaked Basin' },
];

export default function HUD({ world, onPause, onOpenSettings }: { world: WorldData; onPause: () => void; onOpenSettings: () => void }) {
  const [fps, setFps] = useState(60);
  useEffect(() => {
    let frames = 0; let last = performance.now(); let raf = 0;
    const loop = () => {
      frames++;
      const now = performance.now();
      if (now - last >= 1000) { setFps(Math.round((frames * 1000) / (now - last))); frames = 0; last = now; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  const [snap, setSnap] = useState<Snap>({ x: 0, z: 152, health: 100, stamina: 100, yaw: 0, locked: false, zone: 'Valley Trail', speed: 0 });
  const [helpOpen, setHelpOpen] = useState(true);
  const [objOpen, setObjOpen] = useState(true);
  const [isTouch, setIsTouch] = useState(false);
  const joyRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef<HTMLDivElement>(null);

  const prompt = useGameStore((s) => s.prompt);
  const dialogue = useGameStore((s) => s.dialogue);
  const toast = useGameStore((s) => s.toast);
  const collected = useGameStore((s) => s.collected);
  const visited = useGameStore((s) => s.visited);
  const clockHours = useGameStore((s) => s.clockHours);
  const weather = useGameStore((s) => s.weather);
  const cameraMode = useGameStore((s) => s.settings.cameraMode);
  const setDialogue = useGameStore((s) => s.setDialogue);

  useEffect(() => {
    const id = window.setInterval(() => {
      setSnap({
        x: Math.round(LIVE.playerPos.x), z: Math.round(LIVE.playerPos.z),
        health: Math.round(LIVE.health), stamina: Math.round(LIVE.stamina),
        yaw: LIVE.camYaw, locked: LIVE.pointerLocked,
        zone: ZONE_LABELS[LIVE.zone] ?? zoneLabel(LIVE.playerPos.x, LIVE.playerPos.z),
        speed: Math.round(LIVE.speed * 3.6),
      });
    }, 120);
    setIsTouch(window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);
    return () => window.clearInterval(id);
  }, []);

  const crystals = collected.filter((c) => c.startsWith('crystal-')).length;
  const totalCrystals = world.interactables.filter((i) => i.kind === 'pickup').length;
  const hh = Math.floor(clockHours);
  const mm = Math.floor((clockHours - hh) * 60);
  const clockStr = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  const isNight = clockHours < 6.2 || clockHours > 18.4;

  // compass
  const headingDeg = ((-snap.yaw * 180) / Math.PI % 360 + 360) % 360;
  const cardinals = [{ l: 'N', a: 0 }, { l: 'E', a: 90 }, { l: 'S', a: 180 }, { l: 'W', a: 270 }];
  const relAngle = (a: number) => {
    let d = a - headingDeg;
    while (d > 180) d -= 360;
    while (d < -180) d += 360;
    return d;
  };

  const joyDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    joyMove(e);
  };
  const joyMove = (e: React.PointerEvent) => {
    const box = joyRef.current?.getBoundingClientRect();
    if (!box) return;
    let dx = (e.clientX - (box.left + box.width / 2)) / (box.width / 2);
    let dy = (e.clientY - (box.top + box.height / 2)) / (box.height / 2);
    const l = Math.hypot(dx, dy);
    if (l > 1) { dx /= l; dy /= l; }
    LIVE.touch.x = dx; LIVE.touch.y = dy;
    if (stickRef.current) stickRef.current.style.transform = `translate(${dx * 34}px, ${dy * 34}px)`;
  };
  const joyUp = () => {
    LIVE.touch.x = 0; LIVE.touch.y = 0;
    if (stickRef.current) stickRef.current.style.transform = 'translate(0px, 0px)';
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-20 font-sans">
      {/* low-health vignette */}
      {snap.health < 35 && (
        <div className="absolute inset-0 animate-pulse" style={{ background: 'radial-gradient(ellipse at center, transparent 55%, rgba(160,20,10,0.45) 100%)' }} />
      )}

      {/* top-left: vitals */}
      <div className="absolute left-4 top-4 w-56 rounded-2xl border border-white/15 bg-black/35 p-3 backdrop-blur-md">
        <div className="mb-2 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-400/90 font-display text-sm font-bold text-[#231605]">R</span>
          <div className="leading-tight">
            <div className="text-sm font-bold text-white">Rowan</div>
            <div className="text-[11px] font-medium text-white/60">{snap.zone}</div>
          </div>
          <button onClick={onPause} className="pointer-events-auto ml-auto rounded-lg bg-white/10 p-1.5 text-white transition hover:bg-white/25" title="Pause (P)">
            <Pause size={15} />
          </button>
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Heart size={13} className={snap.health < 35 ? 'text-red-400' : 'text-rose-300'} />
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/15">
              <div className={`h-full rounded-full transition-all duration-300 ${snap.health < 35 ? 'bg-red-400' : 'bg-rose-400'}`} style={{ width: `${snap.health}%` }} />
            </div>
            <span className="w-7 text-right text-[11px] font-bold text-white/85">{snap.health}</span>
          </div>
          <div className="flex items-center gap-2">
            <Zap size={13} className="text-amber-300" />
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-amber-400 transition-all duration-200" style={{ width: `${snap.stamina}%` }} />
            </div>
            <span className="w-7 text-right text-[11px] font-bold text-white/85">{snap.stamina}</span>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px] font-semibold text-white/70">
          <span className="flex items-center gap-1"><MapPin size={11} /> {snap.x}, {snap.z}</span>
          <span>{snap.speed} km/h</span>
          <span className="flex items-center gap-1 rounded-full bg-cyan-300/20 px-2 py-0.5 text-cyan-100"><Gem size={11} /> {crystals}/{totalCrystals}</span>
        </div>
      </div>

      {/* objectives */}
      <div className="absolute left-4 top-[168px] hidden w-56 sm:block">
        <div className="rounded-2xl border border-white/15 bg-black/35 backdrop-blur-md">
          <button onClick={() => setObjOpen(!objOpen)} className="pointer-events-auto flex w-full items-center gap-2 px-3 py-2 text-left text-[12px] font-bold uppercase tracking-wider text-amber-200">
            <Compass size={14} /> Journey
            <ChevronDown size={14} className={`ml-auto transition ${objOpen ? '' : '-rotate-90'}`} />
          </button>
          {objOpen && (
            <ul className="space-y-1 px-3 pb-3">
              {OBJECTIVES.map((o) => {
                const done = visited.includes(o.id);
                return (
                  <li key={o.id} className={`flex items-center gap-2 text-[12.5px] ${done ? 'text-emerald-300' : 'text-white/80'}`}>
                    <span className={`flex h-4 w-4 items-center justify-center rounded-full border text-[9px] ${done ? 'border-emerald-300 bg-emerald-300/25' : 'border-white/40'}`}>{done ? '✓' : ''}</span>
                    <span className={done ? 'line-through opacity-70' : ''}>{o.label}</span>
                  </li>
                );
              })}
              <li className="flex items-center gap-2 text-[12.5px] text-white/80">
                <Sparkles size={13} className="text-cyan-300" /> Sun-crystals · {crystals}/{totalCrystals}
              </li>
            </ul>
          )}
        </div>
      </div>

      {/* top-center: compass + toast */}
      <div className="absolute left-1/2 top-3 flex -translate-x-1/2 flex-col items-center">
        <div className="relative h-7 w-64 overflow-hidden rounded-full border border-white/15 bg-black/35 backdrop-blur-md">
          <div className="absolute left-1/2 top-0 h-2 w-0.5 -translate-x-1/2 bg-amber-300" />
          {cardinals.map((c) => {
            const d = relAngle(c.a);
            if (Math.abs(d) > 75) return null;
            return (
              <span key={c.l} className={`absolute top-1/2 -translate-y-1/2 text-[12px] font-extrabold ${c.l === 'N' ? 'text-rose-300' : 'text-white/85'}`}
                style={{ left: `calc(50% + ${d * 1.55}px)`, transform: 'translate(-50%,-50%)' }}>
                {c.l}
              </span>
            );
          })}
          {Array.from({ length: 13 }, (_, i) => {
            const d = (i - 6) * 15;
            return <span key={i} className="absolute top-1/2 h-1.5 w-px -translate-y-1/2 bg-white/40" style={{ left: `calc(50% + ${d * 1.55}px)` }} />;
          })}
        </div>
        {toast && (
          <div key={toast.id} className="animate-toast-in mt-2.5 max-w-sm rounded-xl border border-amber-200/40 bg-[#1c1508]/85 px-4 py-2.5 text-center shadow-xl backdrop-blur-md">
            <div className="flex items-center justify-center gap-2 text-sm font-bold text-amber-200"><Sparkles size={14} /> {toast.title}</div>
            {toast.text && <div className="mt-0.5 text-xs leading-snug text-white/75">{toast.text}</div>}
          </div>
        )}
      </div>

      {/* top-right: clock + minimap */}
      <div className="absolute right-4 top-4 flex flex-col items-end gap-2.5">
        <div className="flex items-center gap-2 rounded-full border border-white/15 bg-black/35 py-1.5 pl-3 pr-3.5 backdrop-blur-md">
          {weather === 'Rain' ? <CloudRain size={15} className="text-sky-200" /> : isNight ? <Moon size={15} className="text-indigo-200" /> : <Sun size={15} className="text-amber-300" />}
          <span className="text-sm font-bold tabular-nums text-white">{clockStr}</span>
          <span className="text-[11px] font-semibold text-white/60">{weather}{isNight ? ' · Night' : clockHours < 11 ? ' · Morning' : clockHours < 17 ? ' · Day' : ' · Dusk'}</span>
          <span className="flex items-center gap-1 border-l border-white/20 pl-2 text-[11px] font-bold tabular-nums" style={{ color: fps < 30 ? '#fca5a5' : fps < 50 ? '#fcd34d' : '#6ee7b7' }}>
            <Gauge size={12} />{fps}
          </span>
          <button onClick={onOpenSettings} className="pointer-events-auto rounded-full bg-white/12 p-1.5 text-white transition hover:bg-white/25" title="Settings (performance, graphics…)">
            <Settings2 size={14} />
          </button>
        </div>
        <MiniMap world={world} />
      </div>

      {/* first-person crosshair */}
      {cameraMode === 'first' && <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80 shadow" />}

      {/* bottom-left controls */}
      {!isTouch && (
        <div className="absolute bottom-4 left-4">
          <div className="rounded-2xl border border-white/15 bg-black/35 backdrop-blur-md">
            <button onClick={() => setHelpOpen(!helpOpen)} className="pointer-events-auto flex items-center gap-2 px-3 py-2 text-[12px] font-bold uppercase tracking-wider text-white/85">
              Controls <ChevronDown size={14} className={`transition ${helpOpen ? '' : '-rotate-90'}`} />
            </button>
            {helpOpen && (
              <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 px-3 pb-3 text-[12px] text-white/75">
                <span className="font-bold text-white">WASD</span><span>Move · Shift sprint · Space jump</span>
                <span className="font-bold text-white">Mouse</span><span>Click world to capture · orbit camera</span>
                <span className="font-bold text-white">E</span><span>Interact / talk</span>
                <span className="font-bold text-white">F</span><span>First-person camera</span>
                <span className="font-bold text-white">P / Esc</span><span>Pause menu</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* click-to-capture hint */}
      {!isTouch && !snap.locked && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 rounded-full border border-white/20 bg-black/50 px-4 py-1.5 text-xs font-semibold text-white/85 backdrop-blur-md">
          Click the world to capture the mouse
        </div>
      )}

      {/* interaction prompt */}
      {prompt && !dialogue && (
        <button
          onClick={() => performInteraction()}
          className="pointer-events-auto absolute bottom-28 left-1/2 flex -translate-x-1/2 items-center gap-2.5 rounded-full border border-amber-200/50 bg-black/60 py-2 pl-2 pr-4 shadow-xl backdrop-blur-md transition hover:bg-black/75"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-400 font-display text-sm font-bold text-black shadow">E</span>
          <span className="text-sm font-semibold text-white">{prompt.label}</span>
        </button>
      )}

      {/* dialogue */}
      {dialogue && (
        <div className="pointer-events-auto absolute bottom-20 left-1/2 w-[min(560px,92vw)] -translate-x-1/2 rounded-2xl border border-white/20 bg-[#0b1826]/88 p-4 shadow-2xl backdrop-blur-md">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display text-base font-bold text-white" style={{ background: dialogue.color ?? '#3e7ca3' }}>
              {dialogue.speaker.charAt(0)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-white">{dialogue.speaker} {dialogue.role && <span className="ml-1 text-xs font-medium text-white/55">· {dialogue.role}</span>}</div>
              <p className="mt-1 text-[15px] leading-relaxed text-slate-100/90">{dialogue.text}</p>
            </div>
            <button onClick={() => setDialogue(null)} className="rounded-lg p-1 text-white/60 hover:bg-white/10 hover:text-white"><X size={16} /></button>
          </div>
          <div className="mt-2 text-right text-[11px] font-semibold text-white/45">Press E near them again to keep talking</div>
        </div>
      )}

      {/* touch controls */}
      {isTouch && (
        <>
          <div ref={joyRef} className="pointer-events-auto absolute bottom-8 left-5 h-32 w-32 rounded-full border border-white/25 bg-white/10 backdrop-blur-sm"
            onPointerDown={joyDown} onPointerMove={(e) => { if (e.buttons) joyMove(e); }} onPointerUp={joyUp} onPointerCancel={joyUp}>
            <div ref={stickRef} className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/35 shadow-lg">
              <Footprints size={20} className="text-white" />
            </div>
          </div>
          <div className="pointer-events-auto absolute bottom-8 right-5 flex flex-col items-end gap-2.5">
            <button className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-400/90 text-black shadow-lg active:scale-95"
              onPointerDown={() => { LIVE.touch.interact = true; }} title="Interact"><Hand size={22} /></button>
            <div className="flex gap-2.5">
              <button className={`flex h-12 w-12 items-center justify-center rounded-full shadow-lg active:scale-95 ${LIVE.touch.sprint ? 'bg-cyan-300 text-black' : 'bg-white/25 text-white'}`}
                onPointerDown={() => { LIVE.touch.sprint = !LIVE.touch.sprint; }} title="Sprint toggle"><Zap size={19} /></button>
              <button className="flex h-14 w-14 items-center justify-center rounded-full bg-white/25 text-white shadow-lg active:scale-95"
                onPointerDown={() => { LIVE.touch.jump = true; }} title="Jump"><ArrowBigUp size={24} /></button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
