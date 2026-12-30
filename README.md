<p align="center">
  <img src="public/logo.png" width="150" height="150" alt="Aethervale logo — snowy peaks, waterfall lake and a village cottage">
</p>

<h1 align="center">Aethervale</h1>

<p align="center">
  <strong>A fully playable procedural 3D open-world exploration game in the browser.</strong><br>
  Seeded terrain, biomes, a waterfall lake, a timber village, roads, animated characters,<br>
  vehicles, day/night weather and synthesized audio — all generated in code. No external assets.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/genre-open--world%20exploration-brightgreen" alt="Genre">
  <img src="https://img.shields.io/badge/stack-React%20%7C%20TypeScript%20%7C%20Three.js-blue" alt="Stack">
  <img src="https://img.shields.io/badge/backend-frontend--only-lightgrey" alt="Frontend only">
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License">
</p>

<p align="center">
  <img src="docs/hero-menu.png" width="820" alt="Aethervale main menu over the live procedural valley">
</p>
<p align="center"><em>Main menu over the live, orbiting procedural valley.</em></p>

---

## Table of contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Quick start](#quick-start)
- [Controls](#controls)
- [How to play](#how-to-play)
- [World & places](#world--places)
- [Settings & performance](#settings--performance)
- [Project structure](#project-structure)
- [Architecture notes](#architecture-notes)
- [Known limitations](#known-limitations)
- [Troubleshooting](#troubleshooting)
- [Tech stack](#tech-stack)
- [License](#license)

## Features

- **Procedural world from a seed** — seeded Perlin terrain (mountains, valleys, lake basin, waterfall cliff, desert), biome vertex-color painting, winding roads and paths, and landmark placement are all generated from a single deterministic seed. Same seed → same valley.
- **Procedurally built village** — 15 generated buildings (lodge, cottages, shop, tower, barn, modern house, boathouse, forge, desert adobe…) with varied roofs, chimneys, balconies, porches, awnings, ivy and stone foundations, all with collision.
- **Articulated procedural characters** — capsule-limb rigs with layered clothing, hairstyles and accessories, procedural walk/run/idle/jump/talk animation. 7 wandering villagers with dialogue, face-the-player reactions and waving.
- **Living environment** — day/night cycle with sun/moon, gradient sky shader, stars, dusk fog, drifting clouds, rain weather, animated lake/waterfall shaders, flickering campfires and lanterns, emissive windows at night.
- **Interaction** — press `E` to talk, open lodge doors, toggle campfires, read signs, inspect vehicles (with horn honks), open the waterfall chest and collect 14 hidden sun-crystals.
- **Vehicles** — parked procedural cars/pickup/cart plus an autonomous shuttle driving the valley road.
- **Procedural audio** — WebAudio-synthesized wind, birdsong, lake water, rain, footsteps and UI cues. Zero audio files.
- **Performance systems** — chunked instanced vegetation with distance culling, shared canvas textures, throttled shadow updates, adaptive resolution scaling, and one-click Performance/Balanced/Quality presets with a live FPS counter.
- **Save anywhere** — autosave every ~18 s, pause-menu save, and Continue from the main menu (`localStorage`).

## Screenshots

| Spawn — trail sign & interaction prompt | Arriving in Aethervale Village |
| :---: | :---: |
| <img src="docs/gameplay-trail-sign.png" width="400" alt="Player at the trail sign with an interaction prompt"> | <img src="docs/gameplay-village.png" width="400" alt="Player arriving in the timber village, objective completed"> |
| *Spawn vista: HUD with health/stamina, compass, minimap, journey checklist and controls help.* | *Village discovery toast replaced by the completed objective; lake and waterfall visible ahead.* |

| Settings — performance presets | Main menu |
| :---: | :---: |
| <img src="docs/settings.png" width="400" alt="Settings menu with Performance, Balanced and Quality presets"> | <img src="docs/hero-menu.png" width="400" alt="Aethervale main menu"> |
| *One-click Performance / Balanced / Quality presets plus adaptive resolution, shadows, render distance, FOV, camera, audio and day-length controls.* | *New Game with seed picker, Continue (autosave), Settings and About over the live valley.* |

## Quick start

### Prerequisites

- **Node.js 18+** (20+ recommended) and npm
- A modern desktop browser with **WebGL2** (Chrome/Edge/Firefox/Safari). A GPU is recommended; touch controls work on mobile.

### Run the game

```bash
npm install
npm run dev
```

Then open the printed local URL:

```
➜  Local:   http://127.0.0.1:5174/
```

> **Port note:** the dev server is pinned to **5174** via `vite.config.ts`, so it can run beside another Vite app on 5173. If 5174 is busy, Vite automatically uses the next free port — open the URL it prints.

### Production build

```bash
npm run build      # tsc type-check + Vite build into dist/
npm run preview    # serve the production build locally
```

| Script | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server (port 5174) |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Preview the production build |

## Controls

| Input | Action |
| --- | --- |
| `W A S D` / arrow keys | Move (camera-relative) |
| Mouse | Click the world to capture the pointer, then orbit the camera (drag fallback also works) |
| `Shift` | Sprint (drains stamina) |
| `Space` | Jump |
| `E` | Interact / talk |
| `F` | Toggle first-person ↔ third-person camera |
| `P` or `Esc` | Pause menu |

On touch devices a virtual joystick plus Jump / Interact / Sprint buttons appear automatically.

## How to play

1. On the main menu choose a **world seed** (or press *Random*), then click **New Game**. The same seed always rebuilds the identical valley. **Continue** restores your autosave.
2. **Click the world once** to capture the mouse for camera control; `Esc`/`P` pauses and releases it.
3. Follow the trail north into the village, complete the **Journey** checklist (top-left HUD), and hunt for the **14 sun-crystals** hidden at landmarks. Talk to villagers with `E` for hints.

## World & places

| Place | Where / what |
| --- | --- |
| **Whisperwood trail & spawn** | Start — hero trees, trail sign, first crystal nearby |
| **Aethervale Village** | North on the trail — plaza, Willow Lodge, general store, stalls, well, bonfire, lamps & bunting |
| **Silvermere Lake & Falls** | North-west past the village — animated lake, shader waterfall with foam/mist, boathouse, old chest below the falls |
| **Eastfield** | East trail — farmhouse, Poppy Cottage, Emberforge Workshop, fields and fences |
| **Whisperwood** | Hermit's cabin in the north-west pines |
| **Sunbaked Basin** | South-east desert — cacti, dunes and a lonely adobe oasis |
| **The High Peaks** | The enclosing mountain ring — snowline hikes and vista crystals |

## Settings & performance

Open Settings from the main menu, the pause menu, or the **gear icon** in the top-right HUD (next to the live **FPS counter**):

- **Presets (one click):**
  - *Performance* — max FPS: low pixel ratio, shadows off, 180 m render distance, reduced grass density
  - *Balanced* — recommended default (1024 shadows, 270 m, adaptive resolution on)
  - *Quality* — prettiest: 2048+ shadows, 380 m view distance
- **Adaptive resolution** — automatically scales render resolution to hold a smooth frame rate.
- **Graphics:** quality preset, shadows on/off, shadow resolution (512–4096), render distance (150–460 m), FOV.
- **Camera:** third/first person, mouse sensitivity, invert Y.
- **Audio** volume, and **day length** (Relaxed → Rapid — handy for seeing night quickly).

Settings and saves live in `localStorage` (`aethervale-settings-v1`, `aethervale-save-v1`). The game autosaves every ~18 s while playing, on pause, and via the pause-menu **Save Game**.

> **Tip:** if FPS feels low (the counter turns red below 30), switch to the **Performance** preset and lower render distance / shadow resolution.

## Project structure

```
src/
  App.tsx                        # shell: menu/HUD/pause flow, saves, seed handling
  main.tsx
  index.css                      # Tailwind v4 + UI animations
  components/
    game/
      GameCanvas.tsx             # R3F Canvas + adaptive resolution
      Player.tsx                 # third/first-person controller, camera, collisions, zones
      NPC.tsx                    # villager wander / face-player AI
      InteractionSystem.tsx      # E-interaction scanning + actions
      WorldObjects.tsx           # terrain, roads, vegetation chunks, props, traffic
    ui/                          # MainMenu, HUD, MiniMap, PauseMenu, SettingsMenu
  systems/
    world/WorldGenerator.ts      # seeded terrain, biomes, roads, buildings, placement, colliders
    buildings/                   # building specs, roof geometry, BuildingMesh
    characters/ProceduralCharacter.tsx   # articulated character + procedural gait animation
    vehicles/VehicleMesh.tsx     # procedural car / pickup / cart
    environment/Environment.tsx  # sky, sun/moon, weather, water, waterfall, clouds, rain
    audio/SoundEngine.ts         # fully synthesized WebAudio ambience & SFX
  stores/gameStore.ts            # zustand store, settings, saves, per-frame LIVE state
  utils/                         # seeded Perlin noise/RNG, procedural canvas textures
  types/game.ts
public/
  logo.svg / logo.png            # app logo (512px)
  favicon.svg                    # tab favicon
  apple-touch-icon.png           # 180px iOS icon
  site.webmanifest               # PWA manifest
docs/                            # README screenshots
```

## Architecture notes

- **Deterministic seeds** — a `mulberry32` RNG plus a seeded Perlin implementation drive generation, so any seed reproducibly rebuilds the same valley in the same layout.
- **No React re-renders in the loop** — per-frame state (player pos, stamina, NPC positions, doors, time…) lives in a mutable `LIVE` singleton outside React; Zustand updates only for discrete events (prompts, dialogue, toasts, clock), and HUD elements poll `LIVE` at UI rates.
- **Collision** — analytic terrain height (the same function that builds the mesh) plus circle colliders for buildings, trees, boulders and props; the camera boom shortens against terrain and buildings.
- **Frontend-only by design** — saves/settings use `localStorage`; the store/generator boundaries keep the door open for a future backend/multiplayer layer.

## Known limitations

- Building doors open and close, but interiors aren't modeled yet.
- Parked vehicles can be inspected/honked; driving is stubbed for a later phase (the traffic shuttle AI is in).
- GLTF/GLB loading is available via Three.js, but every current asset is procedural, so the game runs fully offline with zero downloads.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `npm install` errors | Delete `node_modules` + `package-lock.json` and reinstall with Node 20+. |
| Port 5174 in use | Vite will offer the next free port — open the URL it prints, or free 5174 and restart. |
| Mouse doesn't turn the camera | Click the 3D view once to capture the pointer; `Esc` releases it and pauses. Dragging also orbits. |
| Low FPS / choppy | Settings (gear in HUD) → **Performance** preset; lower render distance/shadow size; keep *Adaptive resolution* on. |
| Black screen | Ensure WebGL2 is enabled and hardware acceleration is on; try a fresh tab. |
| Lost progress | Saves are stored per-browser/origin in `localStorage` (`aethervale-save-v1`); clearing site data removes them. Use **Continue** on the main menu. |

## Tech stack

React 19 · TypeScript · Vite 6 · Three.js · React Three Fiber 9 · Zustand · Tailwind CSS 4 · Lucide icons. All geometry, canvas textures and audio are generated at runtime — the only network requests are the app bundle itself.

## License

Released under the [MIT License](LICENSE).
