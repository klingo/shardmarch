# Shardmarch: 1v1 pixel-art auto-battler (browser)

> The plan as approved before building started, kept for reference. It is not updated: where it differs from the game, [decisions.md](decisions.md) is right.

## Context
Build a new game from scratch (the current folder holds only `.idea`). The player (left) and an NPC (right) place buildings that spawn units automatically; units march across a scrolling battlefield and attack the enemy's units, buildings and main keep. Destroying the keep wins.

Decisions made with you: title **Shardmarch** (classic fantasy, crystals as second currency), EXP gives **building veterancy + commander powers**, **desktop first**, **15–20 minute** matches, **continuous unit spawning**, an **army stance** control, achievements and a front-line bar. Repository: `klingo/shardmarch` (public, holds only a LICENSE). TypeScript + Vite, deployable to GitHub Pages.

## Game design (all numbers are starting values, tuned by simulation)

**Battlefield.** About 3–4 screens wide, side-top view with some depth so units spread out. Each side, from the screen edge inward (mirrored for the enemy):

`Gold Mines | Keep | 10 building plots | 4 tower slots | tower range | home crystals | ... rich crystals mid-field ...`

Only the Gold Mines are behind the keep. That area is safe: enemies cannot walk past the keep, and neither attacks nor powers can target it.

Scroll by drag, wheel, arrow keys/A-D, screen edge and a clickable minimap.

**Economy.**
- *Gold:* small keep income plus upgradeable Gold Mines on their own plots (about 4) behind the keep. Kills pay a small bounty.
- *Crystals:* a Gatherer Lodge **takes one of the 10 building plots**, so each lodge means one spawner fewer. Its gatherers walk out to a deposit and carry crystals back. The home deposit is a little way out on the battlefield, beyond the reach of your towers even when fully upgraded, and holds poorer crystals. The rich deposit is mid-field. Gatherers can be attacked and killed. Target for tuning: one upgraded lodge supplies most strategies, a second is only for crystal-heavy armies. Crystals pay for tier 2–3 research, the Golem and the Gryphon.

**Free building choice.** Any spawner can go on any plot, as often as you like, including the same one on every plot. Gatherer Lodges share these plots. The only limits are plots, resources and the unit cap. Buildings can be demolished for a partial refund.

**Control.** Units leave as soon as they are trained. One army-wide stance: **Advance**, **Hold** (gather at your towers) or **Charge** (faster, takes more damage), with a short cooldown between changes. The AI uses it too.

**Front-line bar.** A tug-of-war bar at the top shows where the fighting is and which way it is moving.

**Achievements and records,** saved in the browser: achievements, fastest win per difficulty, match history.

**Spawner buildings (8, the first faction)**

| Building | Unit | How it plays |
|---|---|---|
| Barracks | Footman | cheap, balanced melee |
| Bulwark Hall | Shieldbearer | very short range, slow, high HP |
| Archery Range | Archer | long range, fragile |
| Wolf Den | Dire Wolf | fast, dodges, leaps at backline units |
| Chapel | Cleric | heals allies, weak attack |
| Mage Tower | Pyromancer | splash damage, slow attack |
| Golem Forge | Shard Golem | huge, expensive, bonus vs buildings |
| Aviary | Gryphon Rider | flies; only ranged units and towers can hit it |

**Upgrades**
- Unit research (per type, only stats that fit it): HP, attack, range, move speed, attack speed, dodge, crit, HP regen, heal power, splash radius.
- Spawner building upgrades: HP, spawn speed, twin-spawn chance, promoted-unit chance.
- Gold Mines: income. Gatherer Lodge: gatherer count, carry amount and walking speed.
- Towers: each slot gets an **Arrow Tower** (Pierce; fast, long range) or an **Arcane Tower** (Magic; slower, stronger against Plate and Stone). Upgrades: HP, attack, range, attack speed, and Thornwall (reflects part of melee damage back at the attacker).
- Keep: has its own automatic archers (Pierce). Upgrades: HP, attack, range, attack speed, Thornwall.

**Attack and armor types** (damage multiplier, attack vs armor)

| Attack / Armor | Cloth | Leather | Plate | Stone | Fortified |
|---|---|---|---|---|---|
| Blade | 1.25 | 1.25 | 0.75 | 0.5 | 0.5 |
| Pierce | 1.5 | 1.0 | 0.5 | 0.5 | 0.5 |
| Crush | 1.0 | 0.75 | 1.5 | 1.25 | 1.5 |
| Magic | 0.75 | 1.0 | 1.25 | 1.5 | 0.75 |

| Unit | Attack | Armor |
|---|---|---|
| Footman | Blade | Plate |
| Shieldbearer | Crush | Plate |
| Archer | Pierce | Leather |
| Dire Wolf | Blade | Leather |
| Cleric | Magic | Cloth |
| Pyromancer | Magic | Cloth |
| Shard Golem | Crush | Stone |
| Gryphon Rider | Pierce | Leather |

Gatherers wear Cloth, and buildings, towers and keeps are Fortified. Tooltips show each unit's types and what it is strong or weak against, and the Normal and Hard AI use the same table to counter-pick.

**EXP**
- *Veterancy:* a building earns EXP from its own units' kills and damage (healing for the Chapel). Levels 2 and 3 each offer 1 of 2 perks, for example Archers: piercing shot or fire arrows.
- *Commander meter:* every enemy unit or building killed fills it. Spend it on Meteor Strike (area damage), Healing Rain or Frost Nova (slow).

**Pacing.** Unit cap per side; after about 18 minutes "Shardstorm" sudden death damages both keeps more and more, so matches end.

**Difficulty.** All three use the same rules, income and command interface as the player. No cheating.
- Easy: slow decisions, fixed simple build order, rarely upgrades.
- Normal: balances economy and army, basic counter-picking, uses powers.
- Hard: counter-picks your army, times attack waves, contests crystals, aims powers at clusters, and tests candidate moves by simulating a short way ahead. Its weights are tuned by AI-vs-AI tournaments.

## Technical approach
- TypeScript (strict), Vite, Vitest. No game engine: Canvas 2D for the world, HTML/CSS overlay for menus and panels.
- **Simulation separate from rendering:** deterministic fixed time step, seeded randomness, no DOM access. Player and AI both act through the same `Command` objects. This allows headless balancing, AI look-ahead (in a Web Worker) and tests.
- **Art:** original pixel art defined in code (palette + pixel grids), animated walk/attack/death, drawn with integer scaling and smoothing off. No external assets. Expect clean and consistent, but simpler than hand-drawn art.
- **Sound:** synthesized effects and a short chiptune loop via Web Audio, with mute.
- Extras: main menu, difficulty select, tooltips, pause, 1x/2x speed, end screen with stats, settings in localStorage.

**Balance data in JSON.** All tunable numbers live in JSON files: units, buildings, towers, keep, upgrades, perks, powers, the attack/armor table, economy, pacing and AI weights. The code holds behaviour (how healing or leaping works), the JSON holds the values. The files are checked when loaded and in tests, so a typo or missing field gives a clear error. A short `src/data/README.md` explains the fields, since JSON has no comments. Changes show at once in the dev server; the live site needs a rebuild.

**Factions in JSON (only one ships now).** Each faction is a folder under `src/data/factions/<name>/` listing its own units, spawner and economy buildings, towers, keep, upgrades, perks, commander powers, colours and sprite names. Folders are picked up automatically, and each side of a match is given a faction. Simulation, UI and AI read these definitions and never rely on unit names. A new faction built from existing abilities needs only JSON and sprites (a placeholder is shown until drawn); a brand-new ability needs code. A README in `src/data/` explains how to add one.

## Game simulator (included)
`npm run sim` runs matches without graphics, using the same simulation as the game:
- any AI level or scripted strategy against any other, and any faction against any faction;
- many seeded matches, with a report of win rates, match length, damage and cost efficiency per unit, and upgrade use;
- try changed values from an override file without editing the real JSON;
- a balance check that includes one-building armies (such as 8 Aviaries), so that each has a counter;
- a limited number of parallel workers, so the computer stays usable.

It tunes the first faction and the AI, and later checks a new faction against existing ones.

## Layout
```
src/sim/     state, step loop, combat, movement, economy, research, veterancy, commands
src/data/    shared JSON (matchup table, economy, powers, AI), loaders, validation
src/data/factions/kingdom/   JSON for units, buildings, towers, keep, upgrades, perks
src/ai/      easy, normal, hard, worker
src/render/  canvas renderer, camera, sprites, effects
src/ui/      HUD, build/upgrade panels, minimap, menus
src/audio/   synth
scripts/     game simulator and balance tournament
tests/       Vitest
.github/workflows/deploy.yml   test, build, publish to GitHub Pages
```
`vite.config.ts` uses `base: './'` so it works under any repository name.

## Project folder
Rename `unnamed-project` to `shardmarch`. Windows won't rename a folder that WebStorm and this session have open, so I will create `D:\Programs\JetBrains\Projects\shardmarch` next to it, clone `https://github.com/klingo/shardmarch.git` into it (keeping the LICENSE), copy `.idea` over (renaming the module files to match) and build there. You then open the new folder in WebStorm; I leave the old folder for you to delete once both programs are off it.

## Build order
1. Create the `shardmarch` folder from the repository, scaffold, simulation core with keep, Barracks, Footman and Archer, plus tests.
2. Renderer, camera, HUD, building placement, stance, front-line bar: first playable.
3. All units, towers, crystals and gatherers.
4. Research, upgrades, veterancy, commander powers, sudden death.
5. The three AIs, game simulator, balance tuning.
6. Art polish, sound, menus, achievements, tutorial hints, README.

The deploy workflow is added in step 1. After each step, once tests pass, I commit and push to `main`, so GitHub Pages redeploys and you can try it online. I will set the Pages source to GitHub Actions.

## Verification
- Vitest: JSON validation, combat, the attack/armor table, Thornwall, keep defences, the safe area behind the keep, lodges using plots, home crystals outside tower range, a match with two differing test factions, economy, upgrades, veterancy, win condition, determinism (same seed and commands give the same result).
- Headless matches: Hard beats Normal in at least 90% and scripted rush, turtle and greed strategies in at least 90%; Normal beats Easy in at least 90%; median length 15–20 minutes; no single building dominates.
- `npm run build`, then play the production build in Chrome: every building, upgrade and power, scrolling, win and loss, no console errors.
- These measurements can't show how hard Hard feels to a person, so your playtesting decides the final tuning.

## Assets and requirements from you
I create all assets: pixel-art sprites, animations, buildings, backgrounds, UI, sound effects and music. Nothing is taken from other games or asset packs. You need to provide nothing else to start. A quick web search found no game called "Shardmarch"; that is not a trademark check.
