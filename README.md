# Pelagic — Endless Ocean Boat Game

A 3D browser ocean sailing and sea-monster combat game built with React, TypeScript, Tailwind CSS, and Three.js.

## Features

- **Dutch VOC Ship (`dutch_voc_ship.glb`)** with Gerstner wave buoyancy, steering, bow spray, Kelvin V-wake, dynamic stern lantern/cabin windows, and an articulated bow swivel cannon.
- **Endless Ocean & Dynamic Weather**: Clear, Breezy, Fog, Storm (with wind-slanted rain, gusts, thunder, and lightning), plus Morning, Noon, Sunset, and Night skies.
- **Ice Creature Combat (`ice_creature.glb`)**:
  - Click **Monster Spawner** to summon the Ice Creature ahead of the ship; click again to send it away.
  - The creature charges cryo energy inside its jaws and blasts jagged **ice meteors** every **5 seconds** using varied movement-tracking patterns (`Direct Arc`, `Predictive Lead`, `Flank Cross`, `Skim Volley`).
  - Turn sharply with `A`/`D` (or Arrow keys) to dodge incoming meteors and slowly regenerate hull health.
  - Aim with the mouse and shoot with **Left-Click** or **`F`**. **5 direct hits** defeat the creature with chained shockwave explosions, tumbling debris shards, flash lighting, and procedural Web Audio SFX.
  - Catch: your cannon holds **1 round** with a **30-second reload** between shots.
- **Asset Preloader & Loading Screen**: Preloads and parses both texture-optimized 3D GLB models (`1024px` max) with real-time progress bars before entering the scene.
- **Procedural Audio**: Zero external audio files — ocean surf, wind, engine hum, rain, thunder, horn, cannon boom, cryo blast, crystal shatter, and monster roars synthesized via Web Audio.
- **Automatic 2D Fallback**: Falls back to an HTML5 Canvas 2D renderer if WebGL is unavailable.

## Controls

| Action | Control |
| --- | --- |
| Throttle forward / reverse | `W` / `S` or `↑` / `↓` |
| Steer & dodge | `A` / `D` or `←` / `→` |
| Boost speed | `Shift` |
| Spawn / dismiss monster | **Monster Spawner** button |
| Aim & fire cannon | Mouse + **Left-Click** / `F` |
| Look around | Drag (Right-Drag during combat) |
| Camera / Sky / Weather | `C` / `V` / `G` |
| Ship horn / Reset / Mute | `Space` / `R` / `M` |
| Pause / Controls dock | `P` or `Esc` / `H` |

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Scripts

- `npm run dev` — start local Vite dev server
- `npm run build` — build production bundle into `dist/`
- `npm run preview` — preview production build locally
- `npm run lint` — TypeScript type check (`tsc --noEmit`)
- `npx tsx --test src/game/*.test.ts` — run unit tests

## Deploying on Vercel

This repository includes [vercel.json](vercel.json) configured for Vite SPA routing and immutable CDN caching for `/models/*.glb` and `/assets/*`.

1. Import the GitHub repository in Vercel.
2. Keep the default Vite settings (`npm run build`, output directory `dist`).
3. Deploy.
