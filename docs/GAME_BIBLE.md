# MASTER PROMPT: PELAGIC, SEVEN DROWNED BELLS

> **How to use this file**
> 1. Save it in your repo as `docs/GAME_BIBLE.md`.
> 2. Open the project in Antigravity and send the **Kickoff message** (Section 14).
> 3. Then send one **phase message** at a time. Play the build after each phase before you send the next.
> Do not ask for everything in one go. The phases exist so the game stays playable the whole way through.

---

## 1. ROLE AND MISSION

You are the lead game developer, technical artist and cinematic director on an existing browser game called **Pelagic**. It is currently a beautiful sailing demo with one monster. Turn it into a story-driven pirate adventure with the energy of a big shonen anime: huge emotions, an odd found-family crew, ridiculous islands, giant bosses, named special attacks, and cutscenes that make people grin.

**Player fantasy:** "I am the captain of a small, loud, stubborn crew, and we are sailing to the one place everyone says cannot be reached."

**Three pillars. Every feature must serve at least one:**
1. **The horizon always has something on it.** The player is never more than 60 to 90 seconds from something interesting.
2. **The ship is the hero.** Sailing, drifting, ramming and firing should feel great with no upgrades at all.
3. **The crew makes you care.** Every new power arrives with a person and a story.

**Originality rule:** this is an original world. Do not add characters, names, symbols, outfits, powers, music, logos or scenes from any existing anime, manga, film or game. If an asset or idea looks like a known franchise, redesign it.

---

## 2. WHAT ALREADY EXISTS (audit of the live build)

Read the code before you change anything and confirm each of these:

**Tech**
- React UI with Tailwind-style classes, on top of plain Three.js (r188), bundled to static files on Vercel.
- `models/dutch_voc_ship.glb` (about 18 MB) and `models/ice_creature.glb` (about 2.7 MB).
- Fully procedural Web Audio: horn, cannon, monster, splash, hit and sinking sounds.
- Combat is a plain state object with a config block, object pools and an event queue (`cannon_fire`, `monster_hit`, `reload_complete` and so on). **This is a good design. Extend it.**
- The CPU can sample wave height, so objects can float correctly. Reuse that sampler for everything that floats.

**Features**
- Views: Chase, Helm, Wake, Aerial. Sea: Calm, Swell, Choppy. Weather: Auto, Clear, Breezy, Fog, Storm (rain, lightning). Sky: Morning, Noon, Sunset, Night.
- HUD: speed, heading, wind, visibility, distance logged, hull HP, cannon reload, dodge count.
- Keys: W/S, A/D, Shift boost, Space horn, F or click fire, C camera, V time, G weather, H controls, M mute, R reset, P/Esc pause.
- One boss, the Ice Creature: 5 HP, throws ice meteors in four patterns (Direct Arc, Predictive Lead, Flank Cross, Skim Volley).

**Problems to fix**

| # | Problem | Why it matters | Fix |
|---|---|---|---|
| 1 | Cannon reload is **30 s** and the boss needs 5 hits | At least two minutes of a fight is waiting | New gunnery in Section 6 |
| 2 | One dodge heals up to about **30 HP**, one hit costs **20** | Dodging once erases a mistake, so there is no danger | Dodging fills a Resolve meter instead |
| 3 | No islands, goals, loot, upgrades or save | No reason to keep sailing | Sections 4, 7 and 8 |
| 4 | "Monster Spawner" is a main HUD button | Feels like a debug tool and kills surprise | Move to a dev panel (`?dev=1`). Monsters appear through the world |
| 5 | HUD overflows at about 1200 px wide during storm combat, pushing the right-hand buttons off screen | Pause can become unreachable | New HUD in Section 10 |
| 6 | In Helm view a sail and mast block about half the screen | The best view is unusable in fights | Move the camera, fade blocking sails to 15% opacity |
| 7 | Foam turns into large flat white patches in storm and at night | Hides the wave detail | Add foam texture breakup, scale foam brightness by sky light |
| 8 | No on-screen steering found for touch | Phone players can't sail | Touch controls in Section 10 |
| 9 | The bundle seems to contain two versions of the ocean scene and its key handlers | Dead code and double-fix risk | Confirm, then delete the unused one |
| 10 | The ship still carries a real flag and company emblem | Clashes with the new world | New original flag, sail emblem and stern crest |

---

## 3. WORLD AND STORY

### Premise
A hundred years ago, seven great bells rang across the world and their song made the tides. Then, in one night, all seven were sunk. The tides stopped. The sea *unspooled*. Now it goes on forever, and no ship has reached the true horizon since. People live on scattered islands and tell their children the sea has no end.

An old sailors' rhyme says otherwise: ring all seven drowned bells, and the sea will fold back to reveal **the First Shore**.

Everybody laughs at this. The captain does not.

### The truth (reveal slowly)
- **Acts 1 and 2:** The Hush, a grey fleet with cloth-wrapped bells, hunts anyone who makes noise about the legend. They seem like simple tyrants.
- **Act 3:** The bells were not stolen. Their own keepers sank them, on purpose.
- **Act 4:** The song also wakes **the Undertow**, a creature as large as a country. The endless sea is its cage. The Hush are frightened people guarding a lock.
- **Finale:** The bells were never meant to be rung by one hand. Rung alone they wake it. Rung **together by a crew**, they sing it back to sleep. The Hush never trusted anyone enough to try.

**Theme:** silence feels safe, but nobody gets anywhere alone.

### Your ship: the *Lantern Wren*
Keep the current galleon model and make it original: patched cream sails with a hand-painted emblem of **a small bird carrying a lit lantern**, a teal and amber hull trim, a brass horn on the quarterdeck, and a warm stern lamp that is always lit. The ship visibly changes as the crew grows (Section 8).

### The crew
Everyone is an adult with a want, a fear, a running joke, and a job that changes gameplay.

| Crew | Look | Want / fear | Running joke | Gameplay |
|---|---|---|---|---|
| **The Captain** (player names them, default *Wren Halloway*) | Long coat sewn from old sailcloth, brass horn on a strap, wind-burned grin | Wants to hear the first tide. Fears being forgotten | Cannot read a map, holds it upside down | The horn: rings bell powers |
| **Bran Tull**, gunner | Enormous, gentle, lighthouse keeper's oilskins, soot freckles | Wants to light one lamp that never goes out. Afraid of the dark | Names every cannonball before firing it | Faster reload, charged shots |
| **Ilse Quill**, navigator | Ink-stained fingers, maps drawn on the lining of her coat | Has charted 412 islands and set foot on none | Insults the captain's sense of direction, politely | Sea chart, spyglass, wind lines |
| **Mother Pym**, cook | 71, tiny, retired smuggler, ladle on her belt like a sword | Wants to find the ship that left her behind | Every story ends with "and that's why I'm banned there" | Meals: one buff per voyage |
| **Doctor Osric Fenn**, surgeon | Tall, heron-beaked mask, spotless white gloves | Wants to cure one thing nobody has cured. Faints at blood | Faints, wakes, carries on mid-sentence | Repair skill, one revive per voyage |
| **Kettle**, salvager | A walking brass diving suit. Nobody knows who, if anyone, is inside | Wants to know what it is | Answers everything with a number of bubbles | Diving, harpoon, treasure sense |
| **Marisol Vane**, rival turned ally | Mirror-buttoned coat, one gold glove, terrible singing voice | Wants to be the best. Fears being ordinary | Announces her own entrances | Rival races, then finale partner ship, the *Vanity* |

### Antagonists
- **The Hush:** slate-grey ships, padded oars, bells wrapped in cloth. Crews speak in hand signs, with subtitles.
- **Admiral Corvane Ash:** calm, tired, never raises his voice. As a boy he saw the Undertow wake. He is wrong, but he is not evil.
- **Three Wardens:** *Tace* (fog and ambush), *Lull* (sleep-gas shells), *Mute* (a giant armoured ram ship). Each is a mid-boss with a named ship.

---

## 4. WORLD MAP: SEVEN SEAS, SEVEN BELLS

Make the open sea a set of regions of roughly 5 x 5 km. Current top speed is about 15.5 m/s (21 m/s boosted), so place points of interest **900 to 1,400 m apart**. Regions blend through fog walls, storm fronts or colour shifts, never a loading screen. Use a floating origin so far-away coordinates don't jitter.

| # | Region | Look | Sailing twist | Boss | Bell power (horn) |
|---|---|---|---|---|---|
| 1 | **Shiverglass Reach** | Blue ice arches, aurora, frozen shipwrecks | Drifting floes you can ram or slalom | **The Hoarfather** (the existing Ice Creature) | **Frost Bell:** freezes a wave into a ramp or shield wall |
| 2 | **Lanternfall** | Permanent dusk, a market town on stilts, thousands of floating lamps | Your lamp's light is your visibility | **The Wickeater**, a moth-winged whale that eats light | **Lamp Bell:** flash that stuns enemies and reveals hidden things |
| 3 | **The Gallowgreen** | Kelp trees taller than masts, green shafts of light | Kelp grabs slow ships, open lanes shift | **Old Mossback**, a crab wearing a ruined fortress | **Root Bell:** kelp tether to grapple, swing and yank |
| 4 | **Thunderstair** | Waterspouts like pillars, islands at different heights | Ride spouts up to sea terraces | **Skein**, an eel made of storm | **Storm Bell:** lightning that chains between wet targets |
| 5 | **Mirrormere** | Dead calm, perfect reflection, stars at noon | No wind. Momentum and oars only | **The Other Wren**, your own reflection using your upgrades | **Glass Bell:** a decoy copy of your ship |
| 6 | **Cinder Shoals** | Black sand, lava falls, red haze | Heat updrafts, hot water damages the hull | **The Muffler**, Admiral Ash's iron fortress ship | **Forge Bell:** burning broadside that leaves fire on water |
| 7 | **The Undertow** | A whirlpool the size of a city | You sail *down* the spiral wall | **The Undertow** | **Tide Bell:** one colossal wave, with you on top |

**Memorable islands (at least two per region):**
- An island that is asleep and rolls over once a day.
- A town where every building is an upturned hull, and the mayor is a goose.
- A library lighthouse where each beam shows a ship's final hour.
- A volcano used as a public kitchen. Pym is banned.
- An island of doors, only one of which opens.
- A festival that has been "ending tomorrow" for forty years.
- An abandoned Hush school full of children's drawings of bells.
- A museum of fake treasures, one of which is real.

Island visits are short (2 to 6 minutes). Dock, then use an illustrated side-view port screen with 3 or 4 places to click: tavern, shipyard, market, and one oddity. **Do not build on-foot 3D movement in version one.**

---

## 5. CORE LOOP

**Every 30 seconds:** read the waves, drift, dodge, fire, grab floating loot.
**Every 5 minutes:** spot something, choose to investigate, get a surprise, get a reward.
**Every 30 minutes:** new island, crew scene, boss, bell, new power that opens the next sea.

### Encounter director
Every 60 to 90 seconds of quiet sailing, trigger one event, weighted by region, weather and time. Never repeat the last three.

1. Message in a bottle (starts a small treasure hunt)
2. Merchant under attack: save it, ignore it or rob it
3. Dolphin-like *skimmers* race you: win for a speed buff
4. Hush patrol with searchlights: sneak or fight
5. Ghost ship, only at night in fog, that replays its last voyage
6. Whirlpool with treasure at the centre
7. Rogue wave: hit it head-on or take damage
8. Marisol challenges you to a race or a shooting contest
9. A castaway with a story, and maybe a lie
10. Floating shop run by a man who insists he is not lost
11. Sea beast migration: sail through giants without touching them
12. Meteor shower: fallen stars are upgrade material
13. Mutiny of the chickens (comic timed event below deck)
14. A door standing upright in the sea

### Side activities
Bounty hunts, courier races, wreck diving with Kettle (a 60 s oxygen mini-game), fishing with 30 species, cooking, treasure maps you match to coastline shapes, whale-song rhythm challenges with the horn, a photo mode, and a captain's log that writes itself.

---

## 6. COMBAT

### New tuning (put it all in one config file)
- **Broadsides:** Q port, E starboard, 3-ball volley, **6 s** reload per side.
- **Bow chaser:** left click or F, single aimed shot, **3.5 s** reload.
- **Perfect reload:** press again inside a small gold window to cut the reload by 40%. Miss it and add 0.5 s.
- **Charged shot:** hold up to 1.2 s for a heavy ball that staggers.
- **Drift:** hold Shift while turning hard. The stern slides, spray fans out, and a mini-boost builds on release.
- **Brace:** hold Ctrl to cut damage by 60% but lose speed.
- **Ram:** above 24 kt does heavy damage, with a bow upgrade.
- **Dodge:** a near miss no longer heals. It gives **Resolve**, plus 0.25 s of slow motion on a perfect dodge.
- **Healing:** Fenn's repair (hold T, 4 s, 30 HP, 45 s cooldown), food, ports.
- **Regular enemies** take 2 to 4 hits. **Bosses** last 3 to 5 minutes in three phases.

### Resolve and named attacks
Resolve (0 to 100) fills from near misses, perfect reloads, rams and saving people. At 100, press Space to ring the equipped bell at full power:
- 0.4 s freeze frame, ink-splash edges, speed lines
- The captain's portrait slams in, and the attack name appears as big brush lettering
- The camera swings low and wide, the effect plays, and the sound drops to silence for a beat before impact

Tap Space with less Resolve for a small version (25 points).

**Combos to discover:** Frost ramp + boost = airborne broadside. Root tether + ram = slingshot. Storm + rain = double chain. Lamp flash + Glass decoy = enemies shoot each other. Forge fire + Frost = steam cloud to hide in.

### Boss design rules
Every boss has a readable wind-up, a weak point that opens *because of player skill*, one arena change per phase, one cutscene beat between phases, and a finisher.

**Example, the Hoarfather (reuse the existing model and all four meteor patterns):**
- **Phase 1, The Sleeper:** Direct Arc and Predictive Lead. Shoot a meteor during wind-up to burst it in his mouth and expose the heart.
- **Phase 2, The Hunter:** he dives, and a cracking line in the ice shows where he will surface. Adds Flank Cross. Floes give cover but break.
- **Phase 3, The Grief:** the sea freezes in a ring that closes in. Skim Volley. Icicles on his back show old harpoons: hit three to free him.
- **Finisher:** drive up a frozen wave, launch over him, fire straight down.
- **Twist:** he was the Frost Bell's keeper, guarding it in grief. Freed, he bows and sinks peacefully. Not every boss is killed.

---

## 7. PROGRESSION AND REWARDS

- **Currencies:** Shells (common, repairs and upgrades), Star-iron (rare, major upgrades), Stories (from people you help, unlock crew scenes).
- **Renown:** goes up with bold deeds. It changes how ports greet you, what the Hush sends after you, and your **notice poster**, a generated image of your ship, epithet and reward. Epithets come from play style: *The Unhittable*, *The Rammer*, *Friend of Geese*.
- **Upgrade tree, visible on the model:** Hull (plating, ram bow), Sails (new cloth, emblem, colours), Guns (extra ports, shot types: chain, fire, frost, firework), Quarters (crew perks), Lamp (range, colour).
- **Bond scenes:** three per crew member. The third unlocks a duo attack.
- **Choices that echo:** spare or sink each Warden. Spared Wardens turn up in the finale to help.
- **Autosave** to `localStorage` with a version number, wrapped in try/catch. Three slots, plus export and import as a text code.
- **After the story:** Endless Tide mode with random seas, modifiers, a daily seed and boss rush.

---

## 8. CUTSCENE SYSTEM

Build this **before** writing any cutscenes. All cutscenes run in-engine, are data-driven, and blend out of gameplay with no loading.

```ts
type Shot = {
  duration: number;                 // seconds
  camera: {
    from: Vec3; to: Vec3;           // relative to anchor
    lookFrom: Vec3; lookTo: Vec3;
    anchor: 'ship' | 'boss' | 'world' | string;
    fov?: [number, number];
    ease?: 'linear' | 'inOut' | 'outExpo' | 'snap';
    shake?: number;
  };
  line?: { who: CrewId | string; mood: Mood; text: string };
  events?: { at: number; type: CineEvent; data?: unknown }[]; // sound, vfx, anim, weather, time, slowmo
  overlay?: 'none' | 'ink' | 'speedlines' | 'flash' | 'titlecard' | 'memory';
  waitForInput?: boolean;
};
type Cutscene = { id: string; once: boolean; shots: Shot[]; onEnd: GameEvent[] };
```

**Requirements**
- Letterbox bars slide in over 0.4 s. HUD fades. The ship steers itself safely, and the player cannot take damage.
- Dialogue box with layered 2D portraits: six moods each (neutral, joy, fury, shock, sorrow, smug), 2-frame mouth movement, typewriter text, per-character voice blips made with Web Audio.
- Click or Enter advances. **Hold Esc for 1 s to skip.** Skipping must still run every `onEnd` event. Seen scenes can be replayed from the Log.
- Camera never goes under water or through the ship: test against the wave sampler and a ship bounding box.
- Focus the viewer: one subject per shot, 2 to 5 s per shot, hard cuts for action, slow push-ins for emotion.
- Reduced-motion setting removes shake, flashes and speed lines.
- Memory scenes use an ink-wash look on paper with only one colour.
- Build a dev viewer at `?cine=<id>` with play, pause, scrub and next shot.

### Cutscene list

**1. "The Bell Under the World" (opening, 60 s)**
1. Black. One deep bell note. Ripples of light spread over dark water.
2. Ink-wash memory: seven bells on seven towers, tides breathing.
3. Chains snap. Seven bells fall. Each splash removes a sound until there is silence.
4. Title in silence: **PELAGIC**, then *Seven Drowned Bells* drawn by a wake.
5. Smash cut to blazing morning. The *Lantern Wren* bursts through a wave straight at camera, crooked, one sail on backwards.
6. Captain at the wheel, map upside down. "We're definitely not lost." A gull steals the map.
7. The camera swings behind the ship into the normal chase position. Bars open. **The player is now steering.**

**2. "Something Under the Ice" (Hoarfather reveal, 25 s)**
1. Wind dies. Breath fogs. The sea goes flat.
2. Top-down: a shadow five times the ship's length passes beneath.
3. Captain, whispering: "Bran. Tell me that's a cloud."
4. Bran: "Clouds don't have elbows."
5. Close on a cup on deck: the water in it freezes.
6. He rises in slow motion, ice falling like buildings. Camera at deck level, looking *up*.
7. Name card: **THE HOARFATHER, Keeper Who Would Not Leave**. Roar. Fight.

**3. "He Was Waiting" (Hoarfather freed, 40 s)**
1. Last harpoon shatters. No explosion, just quiet snow.
2. Memory: a small creature curled around a bell as people sail away, promising to return.
3. Captain takes off their hat. "They're late. But we came."
4. He lowers his great head to the water and lets the Frost Bell rise.
5. The captain blows the horn. The bell answers. **For the first time in a century, one small tide comes in.** All over the world people look up.
6. On a grey ship far away, Admiral Ash puts down his tea. "Someone rang it."

**4. "The Lamp That Stayed On":** Bran joins. He has kept a dead lighthouse lit for eleven years for one missing ship. The player's stern lamp is the first light to ever answer.
**5. "Four Hundred and Thirteen":** Ilse sets foot on her first island. She takes off her shoes. No dialogue for ten seconds.
**6. "And That's Why I'm Banned There":** comic chase. Pym steals a soup pot from a volcano kitchen while the whole town pursues.
**7. "The Vanity Arrives":** Marisol's grand entrance, interrupted three times by weather.
**8. "What the Admiral Saw":** ink-wash memory of Ash as a boy. The horizon opens one eye.
**9. "Mirrormere":** each crew member meets a reflection that says what they fear. The captain's reflection says nothing at all.
**10. "The Night the Lamp Went Out":** the low point. The *Wren* is wrecked and the crew is split up. The player steers a rowing boat alone, in silence, with no HUD, until one by one five small lights appear.
**11. "All Hands":** pre-finale. Every person you helped sails over the horizon. Ships shown depend on the player's choices. Spared Wardens unwrap their bells.
**12. "The First Shore" (ending):** the crew rings all seven bells together. Player input is one button per crew member, in rhythm. The Undertow closes its eye. The endless sea folds like a page, and there is a beach. The captain steps off, looks at the crew, and asks: "Right. What's behind *that*?" Credits roll over the notice posters you earned.

**Micro-cinematics (2 to 4 s, never block play for long):** island discovery title cards, perfect-dodge close-up, enemy ship breaking in half, level-up toast on deck, first sunrise after a storm, crew reactions to low hull.

---

## 9. ART, ANIMATION AND SOUND

**Look:** keep the realistic water, since it is the game's best feature, and put painterly, graphic elements on top.
- Ink outlines on characters, monsters and special effects, not on the sea.
- Each region gets a strict 4-colour palette plus one accent.
- Impact language: ink splashes, brush strokes, paper texture, bold hand-lettered attack names in an original style.
- Scale: bosses should not fit on screen. Always include a small object for size.
- Characters on deck: simple low-poly figures with strong silhouettes, idle jobs, and reactions (duck during incoming fire, cheer on kills, sleep at night, hold on in storms).

**Juice checklist:** recoil roll on broadside, 60 to 90 ms hit-stop on heavy hits, splinters that float, sails that tear, smoke that follows the wind, water beads on the lens after big waves, screen shake with a slider.

**Audio (extend the procedural engine):**
- Music in layers that fade in with danger: drone, hand drum, strings, brass, choir.
- **The seven-note theme:** each bell gives the soundtrack one more note. The full melody only plays in the finale.
- Three or four original sea shanties the crew hums, instrumental or with newly written words.
- Silence is a tool. Cut everything for half a second before the biggest moments.

**Assets:** build from primitives and shaders first. If you use outside models or sounds, use only licences that allow it, and record each in `CREDITS.md`. Check the source and licence of the two existing models too.

---

## 10. UI, CONTROLS AND ACCESSIBILITY

**HUD (diegetic, minimal)**
- Bottom centre: a brass arc with speed, boost and Resolve.
- Bottom left: hull as a small ship drawing that cracks. Broadside reloads sit on its left and right sides.
- Top centre: compass ribbon with icons for islands, events and quests. Boss bar appears under it only in fights.
- Top right: pause and settings only.
- Weather, sky, sea state and monster spawning move to **Photo Mode / Free Sail** and `?dev=1`.
- Fades out after 4 s of calm sailing.
- Must not overlap or overflow at 360, 768, 1024, 1200, 1440 and 1920 px wide.

**Touch:** left thumb wheel, right side fire, boost and horn buttons, 44 px minimum targets, safe-area padding, landscape hint.
**Gamepad:** full support with rumble.
**Accessibility:** remappable keys, subtitles with speaker names and size options, colour-blind-safe danger shapes (not only colours), shake and flash sliders, aim assist, three difficulty modes including *Story*, and pause at any moment.

**Onboarding:** no text wall. The first 3 minutes teach by doing: steer around the gull's rock, boost to catch the map, horn to scare the gull, fire at a barrel, then the first cutscene.

---

## 11. TECHNICAL RULES

1. Keep the current stack. No engine swap and no large new dependency without asking.
2. Suggested structure:
```
src/game/{core,sailing,combat,bosses,world,events,crew,progression,save}
src/cinematics/{engine,shots,portraits}
src/render/{ocean,sky,weather,vfx,postfx}
src/audio  src/ui  src/data  src/dev
```
3. Game logic is pure TypeScript with no Three.js imports, driven by a fixed 60 Hz step. Rendering reads state and events. Content (bosses, islands, events, dialogue) lives in typed data files.
4. One state machine: `title | sailing | combat | cutscene | port | paused | gameover`. Input is routed by state, with one keyboard handler only.
5. **Performance:** record a baseline first. Target 60 fps on a mid-range laptop and 30 fps on a mid-range phone. Pool projectiles and particles, instance repeated objects, use LODs, no allocations inside the frame loop, and add an automatic quality scaler.
6. **Loading:** compress the ship model (Meshopt or Draco for geometry, KTX2 for textures) with a target under 5 MB and no visible loss. Load each region on approach and free it on exit.
7. Dispose geometries, materials, textures and audio nodes properly.
8. Unit tests for combat math, save migration, the event director and "skip runs onEnd".
9. Never leave the main branch broken. Small commits, one feature each.

---

## 12. BUILD PHASES

Each phase ends with a playable build, a browser check with screenshots, and a short report of what changed, what was tested and what is still rough. **Stop after each phase and wait for approval.**

| Phase | Build | Done when |
|---|---|---|
| **0. Clean-up** | Audit, fix table items 4 to 9, state machine, dev panel, baseline fps | The current game plays the same or better, and nothing overflows at any listed width |
| **1. Feel** | Drift, broadsides, perfect reload, Resolve, new damage and healing, juice | Fighting the Ice Creature is fun for 10 minutes with no story at all |
| **2. Cinematics** | Cutscene engine, portraits, dialogue, viewer, cutscene 1 | Opening plays, skips and hands over control with no camera pop |
| **3. Vertical slice** | Shiverglass Reach: 3 islands, 5 events, Bran, three-phase Hoarfather, Frost Bell, cutscenes 2 to 4, port screen, save | A new player gets a complete 30-minute adventure from title to first bell |
| **4. Systems** | Upgrades, renown and posters, chart, side activities, Ilse and Pym, touch and gamepad | Players choose their own next goal |
| **5. Seas 2 to 4** | One region at a time | Each sea sails differently, not just looks different |
| **6. Seas 5 to 7 and finale** | One at a time, choices pay off, ending | The story can be finished from a fresh save |
| **7. Polish** | Endless Tide, photo mode, balance, performance, accessibility pass | Every target in Section 11 is met |

**If time is short, ship Phase 3.** One superb sea beats seven thin ones.

---

## 13. QUALITY BAR AND "DO NOT" LIST

- Do not add placeholder features that look finished. Label unfinished work clearly.
- Do not replace the ocean shader. Improve it.
- Do not use walls of text, default blue buttons, or emoji as icons.
- Do not make fetch quests with no story, or enemies that are only recoloured.
- Do not take control away from the player for more than 60 s, except the opening and the ending.
- Do not say something works unless you ran it in the browser and watched it.
- Ask before deleting a feature, changing the stack, or using a paid service.

**The test for every feature:** would a player tell a friend about it?

---

## 14. MESSAGES TO SEND

**Kickoff**
> Read `docs/GAME_BIBLE.md` fully, then read the codebase. Don't write game code yet. Reply with: (1) how the current code is organised, (2) anything in Section 2 that is wrong, (3) your plan and file list for Phase 0, (4) the three biggest risks. Save Sections 1, 11 and 13 as the permanent project rules. Then wait for me.

**Each phase**
> Build Phase [N] from `docs/GAME_BIBLE.md`. Give me a task list first, then build it in small commits. Test it in the browser at 1440 px and 390 px wide, take screenshots, and check the console for errors. Finish with what you tested, what is still rough, and how I can try it. Then stop.

**When something feels flat**
> Play [feature] for two minutes in the browser. List the five weakest moments with the time each one happens. Fix the top three using the juice checklist in Section 9, then show me before and after.

**One cutscene**
> Build cutscene [number and name] from Section 8 with the cutscene engine. Show me one screenshot per shot using `?cine=`. Check that skipping halfway still runs every onEnd event.
