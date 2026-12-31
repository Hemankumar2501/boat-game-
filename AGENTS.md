---
description: Permanent project rules for Pelagic — Seven Drowned Bells (Mission, Technical Rules, Quality Bar)
---

# Pelagic — Permanent Project Rules

These rules are derived directly from Sections 1, 11, and 13 of `docs/GAME_BIBLE.md` and apply to every change in this repository.

## 1. Mission, Pillars & Originality

- **Goal:** Turn Pelagic into a story-driven pirate adventure with big shonen-anime energy: huge emotions, an odd found-family crew, memorable islands, giant bosses, named special attacks, and joyous in-engine cutscenes.
- **Player fantasy:** "I am the captain of a small, loud, stubborn crew, and we are sailing to the one place everyone says cannot be reached."
- **Three pillars — every feature must serve at least one:**
  1. **The horizon always has something on it.** The player is never more than 60 to 90 seconds from something interesting.
  2. **The ship is the hero.** Sailing, drifting, ramming and firing should feel great with no upgrades at all.
  3. **The crew makes you care.** Every new power arrives with a person and a story.
- **Originality rule:** This is an original world. Do not add characters, names, symbols, outfits, powers, music, logos or scenes from any existing anime, manga, film or game. If an asset or idea looks like a known franchise, redesign it.

## 2. Technical Rules

1. Keep the current stack (React, TypeScript, Tailwind CSS v4, Three.js r188, Vite). No engine swap and no large new dependency without asking.
2. Target module layout:
   ```
   src/game/{core,sailing,combat,bosses,world,events,crew,progression,save}
   src/cinematics/{engine,shots,portraits}
   src/render/{ocean,sky,weather,vfx,postfx}
   src/audio  src/ui  src/data  src/dev
   ```
3. Game logic is pure TypeScript with no Three.js imports, driven by a fixed 60 Hz step. Rendering reads state and events. Content (bosses, islands, events, dialogue) lives in typed data files.
4. One state machine: `title | sailing | combat | cutscene | port | paused | gameover`. Input is routed by state, with one keyboard handler only.
5. **Performance:** Record a baseline first. Target 60 fps on a mid-range laptop and 30 fps on a mid-range phone. Pool projectiles and particles, instance repeated objects, use LODs, no allocations inside the frame loop, and add an automatic quality scaler.
6. **Loading:** Compress the ship model (Meshopt or Draco for geometry, KTX2 for textures) with a target under 5 MB and no visible loss. Load each region on approach and free it on exit.
7. Dispose geometries, materials, textures and audio nodes properly.
8. Unit tests for combat math, save migration, the event director and "skip runs onEnd".
9. Never leave the main branch broken. Small commits, one feature each.

## 3. Quality Bar & "Do Not" List

- Do not add placeholder features that look finished. Label unfinished work clearly.
- Do not replace the ocean shader. Improve it.
- Do not use walls of text, default blue buttons, or emoji as icons.
- Do not make fetch quests with no story, or enemies that are only recoloured.
- Do not take control away from the player for more than 60 s, except the opening and the ending.
- Do not say something works unless you ran it in the browser and watched it.
- Ask before deleting a feature, changing the stack, or using a paid service.

**The test for every feature:** would a player tell a friend about it?
