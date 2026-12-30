import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { WorldData } from '../../types/game';
import { LIVE, useGameStore } from '../../stores/gameStore';
import { sound } from '../../systems/audio/SoundEngine';

let currentWorld: WorldData | null = null;

export function performInteraction() {
  const world = currentWorld;
  const id = LIVE.currentTargetId;
  if (!world || !id) return;
  const store = useGameStore.getState();

  if (id.startsWith('npc-')) {
    const npc = world.npcs.find((n) => n.character.id === id);
    if (!npc) return;
    const idx = (LIVE.npcLineIndex.get(id) ?? -1) + 1;
    LIVE.npcLineIndex.set(id, idx % npc.lines.length);
    LIVE.npcReactUntil.set(id, performance.now() / 1000 + 4);
    store.setDialogue({ speaker: npc.character.name, role: npc.character.role, text: npc.lines[idx % npc.lines.length], color: npc.character.shirt });
    sound.interact();
    return;
  }

  const it = world.interactables.find((i) => i.id === id);
  if (!it) return;

  switch (it.kind) {
    case 'door': {
      const open = !(LIVE.doorsOpen.get(it.buildingId!) ?? false);
      LIVE.doorsOpen.set(it.buildingId!, open);
      sound.door();
      store.showToast(it.title ?? 'Door', open ? 'The door swings open.' : 'The door clicks shut.');
      break;
    }
    case 'pickup': {
      store.addCollected(it.id);
      sound.pickup();
      const total = world.interactables.filter((i) => i.kind === 'pickup').length;
      const got = useGameStore.getState().collected.filter((c) => c.startsWith('crystal-')).length;
      store.showToast('Sun-crystal collected', `${got} of ${total} found in Aethervale.`);
      break;
    }
    case 'chest': {
      if (!store.collected.includes(it.id)) {
        store.addCollected(it.id);
        sound.discover();
        window.setTimeout(() => sound.pickup(), 250);
      }
      store.setDialogue({ speaker: it.title ?? 'Old Chest', text: it.text ?? '' });
      break;
    }
    case 'campfire': {
      const lit = !(LIVE.campfiresLit.get(it.id) ?? false);
      LIVE.campfiresLit.set(it.id, lit);
      sound.interact();
      store.showToast(lit ? 'Fire crackles to life' : 'Fire settles to embers', lit ? 'Warmth spreads. Night creatures keep their distance.' : undefined);
      break;
    }
    case 'vehicle': {
      sound.honk();
      store.setDialogue({ speaker: it.title ?? 'Vehicle', text: it.text ?? '' });
      break;
    }
    default: {
      sound.interact();
      store.setDialogue({ speaker: it.title ?? 'Sign', text: it.text ?? '' });
    }
  }
}

export default function InteractionSystem({ world }: { world: WorldData }) {
  const scanTimer = useRef(0);

  useEffect(() => {
    currentWorld = world;
    const kd = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'KeyE' && useGameStore.getState().mode === 'playing') performInteraction();
    };
    window.addEventListener('keydown', kd);
    return () => { window.removeEventListener('keydown', kd); if (currentWorld === world) currentWorld = null; };
  }, [world]);

  useFrame((_, dt) => {
    if (LIVE.touch.interact) { LIVE.touch.interact = false; performInteraction(); }
    if (useGameStore.getState().mode !== 'playing') return;
    scanTimer.current -= dt;
    if (scanTimer.current > 0) return;
    scanTimer.current = 0.09;

    const p = LIVE.playerPos;
    const collected = useGameStore.getState().collected;
    let bestId: string | null = null;
    let bestLabel = '';
    let bestD = 3.6;

    for (const it of world.interactables) {
      if ((it.kind === 'pickup' || it.kind === 'chest') && collected.includes(it.id)) continue;
      const d = Math.hypot(p.x - it.x, p.z - it.z);
      if (d < bestD) { bestD = d; bestId = it.id; bestLabel = it.label; }
    }
    if (bestD > 2.9) {
      // NPCs (positions updated by their AI each frame)
      for (const npc of world.npcs) {
        const np = LIVE.npcPositions.get(npc.character.id);
        if (!np) continue;
        const d = Math.hypot(p.x - np.x, p.z - np.z);
        if (d < bestD) { bestD = d; bestId = npc.character.id; bestLabel = 'Talk to ' + npc.character.name; }
      }
    }
    LIVE.currentTargetId = bestId;
    useGameStore.getState().setPrompt(bestId ? { id: bestId, label: bestLabel } : null);
  });

  return null;
}
