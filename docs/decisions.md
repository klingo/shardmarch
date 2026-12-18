# Decisions

Newest changes go into the section they belong to; note the date when a decision is reversed or changed. Started December 2026.

## Game design (chosen by the owner)

- Title **Shardmarch**. "Shardfront" was dropped because another RTS uses it. A quick web search found no game with the new name; that is not a trademark check.
- Classic fantasy. Gold is the main currency, crystals the second.
- EXP gives **building veterancy with perks** plus **commander powers**.
- **Desktop first**; touch is not a goal.
- Target match length **10-15 minutes** (changed from 15-20 during the build).
- **Continuous** unit spawning, not waves.
- One army-wide **stance**: Advance, Hold, Charge.
- Extras wanted: achievements and records, and a tug-of-war **front-line bar**. Offered and not chosen: mid-field objective, enemy scouting panel, random events.
- Buildings are placed freely, any number of the same kind.
- The keep is not at the map edge: Gold Mines sit behind it and can never be attacked.
- **Gatherer Lodges take one of the 10 building plots** (a dedicated plot was considered and rejected, to keep crystals a trade-off). Home crystals lie on the battlefield, beyond the reach of even fully upgraded towers.
- **Gatherers are not assigned by the player** (2026-12-18, replaces choosing a deposit per lodge). They fill the home crystals (limit 3 per side), then the centre (6), then the enemy's home crystals (3). Only as many lodges can be built as 12 fully upgraded gatherers need, currently 2.
- The base is compact, and every tower can reach an attacker at the keep (2026-12-18, from the first playtest).
- Perks, research and building upgrades are visible on units and buildings. A **yellow star** means a promoted unit only; don't use stars for anything else.
- The top bar labels keep health as "Your keep" and "Enemy keep", apart from the front-line bar. A full power meter glows.
- Selecting an empty slot shows only the cards that can be built there.
- 4 tower slots, each an Arrow (pierce) or Arcane (magic) tower. Towers and keep have a thorns upgrade.
- Units have distinct attack and armor types.
- Walking speed is upgradeable for crystal gatherers only; Gold Mines have no workers.
- Factions may be added later with their own units, buildings and stats. Only one ships.
- All stats in JSON; a game simulator for tuning and for checking factions.

## Technical

- Canvas 2D world, HTML overlay, no engine. Deterministic simulation at 20 ticks per second with seeded randomness, shared by game, AI and simulator.
- Art is character grids and rectangle drawing in `src/render`; sound is synthesised in `src/audio`.
- Settings, achievements and match history are in `localStorage`. No mid-match saving.
- Buildings and towers are drawn half transparent while a unit is behind them; units were otherwise hidden completely.
- Looks are data: perks have a `look` object, research tracks and upgrades a `look` name, drawn by `src/render/looks.ts`.
- Tower range was raised for the compact base; tower and keep HP and attack were lowered to compensate.
- Faction folders are discovered automatically; the menu has no faction picker yet.
- **No AI look-ahead or Web Worker** (changed from the plan). A look-ahead for stances was built and removed: Hard won 31% against Normal with it and 81% without.
- Hard was tuned by hand with batches of simulated matches. There is no automated tournament or weight search.
- Keeps fire at several enemies at once (`targets`), added because matches ended after 3-4 minutes.
- Shardstorm sudden death starts at 13 minutes and the match is decided at 18 at the latest.

## Current balance

Simulated, so only an indication of how it plays for a person.

| Matchup | First side wins |
|---|---|
| Hard vs Normal (80 matches) | 94% |
| Normal vs Easy (80 matches) | 100% |
| Hard vs rush | 100% |
| Hard vs greed | 99% |
| Hard vs turtle | 87% (goal 90%) |
| One building type only vs Hard | 0-33% |

Matches mostly run about 10-16 minutes; stalemates run to about 17.

## Open items

- Hard is just short of the goal against turtling.
- Stalemates exceed the 10-15 minute target.
- From the owner's playtests still to hear: whether Hard feels hard, whether match length is right, whether the new visuals and tighter base work.
- Not yet checked: sound by ear, browsers other than Chromium, every upgrade through the interface.
- Ideas not built: faction picker, second faction.
