# Game data

All tunable numbers are in these files. They are checked when the game loads and by `npm test`, so a typo or missing value gives an error naming the field. After changing values, run `npm run sim` to see the effect on balance.

## Shared files

| File | Contents |
|---|---|
| `rules.json` | Field layout, starting resources, unit cap, stances, veterancy, commander meter, match pacing |
| `matchups.json` | Damage multiplier for each attack type against each armor type |
| `ai.json` | Behaviour of Easy, Normal and Hard |
| `invasion.json` | The monster waves: timing, size, growth and the monsters |
| `achievements.json` | Achievement names and texts (the conditions are in `src/ui/records.ts`) |

## Faction files (`factions/<name>/`)

| File | Contents |
|---|---|
| `faction.json` | `id` (same as the folder name), name, team colours |
| `units.json` | Every unit, including the gatherer |
| `buildings.json` | Army buildings, their upgrades, Gold Mine and Gatherer Lodge |
| `defenses.json` | Towers, tower upgrades and the keep |
| `research.json` | Research tracks, their costs and which unit gets which |
| `perks.json` | Veterancy perks |
| `powers.json` | Commander powers |

### Units

`hp`, `attack`, `attackType`, `armorType`, `range`, `attackInterval` (seconds), `speed`, `value` (bounty, EXP and meter gained by whoever defeats it), `canHitAir`, and optionally `flying`, `radius`, `dodge`, `crit`, `critMult`, `regen`, `limit` (the most a side can have alive), `projectile` (`arrow`, `fireball` or `holy`; without it the unit is melee) and `abilities`.

Abilities: `heal`, `splash`, `leap`, `siege`, `slow`, `burn`, `pierce`, `lifesteal`.

### Upgrades

`levels`, a `gold` and `crystals` cost per level, and `value`, the amount each level adds (a fraction such as `0.15` means +15%). The `text` shown to the player is not generated from `value`, so keep the two in step.

### Buildings

`unit`, `gold`, `crystals`, `hp`, `spawnInterval`, `sprite`, and `perks`: one pair of choices for level 2 and one for level 3.

The Gatherer Lodge lists its `deposits` in the order gatherers fill them, each with a `limit` per side and a `carryMultiplier`; `needs` names a keep upgrade that opens the deposit. The number of lodges a side may build follows from the limits.

A perk may have a `look` (colour `swap` by sprite palette letter, `cape`, `plume`, `halo`, `glint`, `motes`, `spikes`, `projectile`). Research tracks and upgrades name a decoration with `look`; the names are drawn in `src/render/looks.ts`.

In `rules.json`, `field.plots` and `field.mines` are `[x, depth]` pairs for the left side; the right side is mirrored.

## Adding a faction

1. Copy `factions/kingdom` to `factions/<name>` and set `id` and colours in `faction.json`.
2. Change units, buildings, research and so on. Ids and names are free to differ.
3. `sprite` names pick the art in `src/render`. Unknown names show a labelled placeholder until drawn.
4. Compare it with the others: `npm run sim -- --fa <name> --fb kingdom -n 40 --a hard --b hard`.

The folder is picked up automatically. The main menu has a portrait for each side that cycles through the factions; its tooltip shows the `text` of `faction.json`. A new kind of ability needs code in `src/sim`.

Newer fields: the faction's `mercenaries` (squad, first `gold` price, `priceGrowth` per hire, `cooldown`), `ai.*.saveShare` (share of earnings put aside for the Colossus), `ai.*.holdBelow` (army share under which the AI Defends), `rules.duplicateCostFactor` (price factor per building of a type already owned; Gold Mines are exempt), `invasion.startLevel` (strength of the first wave), `invasion.count` (monsters in the first wave, more per level, and the most), `invasion.radius`, `charge`, `chargeGrowth` and `minHold` (the rift zone and its meter), `invasion.eruptAfter` (seconds without monsters before wild ones erupt), `invasion.surgesPerLevel` (surges per monster level), `invasion.overrunAfter` (seconds after the rift opens until every eruption is a level stronger), the unit field `airDamage` (extra damage to flyers), `invasion.late` (extra first-wave levels for a late start), `ai.*.opportunist` (attack weak moments), `invasion.strength` (factor on monster health and attack per difficulty), the keep upgrade `targets` (more enemies shot at once per level), `rules.colossus` (the catch-up giant), `ai.*.colossus` (seconds before spare gold goes to it) and `ai.*.elite` (Golem Forges to work towards), the keep upgrades `ward` (share of ranged damage removed per level) and `repair` (health per second per level), and the lodge upgrade `respawn` (faster gatherer replacement per level). Also: `rules.towerRebuild` (seconds a destroyed tower's plot stays in ruins), `rules.colossus.beyond` (how far past the rift's ground the Colossus marches), the unit field `prefersAir` (shoots a flyer in range first), the spawner field `aiWeight` and `ai.*.weightPower` (how much the computer likes a building), and the research stat `airDamage` (extra damage to flyers), `rules.colossus.frostSpeed` (speed while frozen), the unit field `hitsBothLayers` (area damage reaches ground and air), the optional `ai.*.towerBuys`, `towerUpgrades`, `safeCrystals` and `stanceEvery`. A lodge deposit with `needs` is only used when the others are full, cut off or locked, so list it last.

Further settings of `ai.normal` and `ai.hard`: `weights` (factor on how much each building is wanted, by building id); the rules `mercsFirst`, `releaseFund`, `safeLodges`, `spare`, `hoard` (seconds before the rift), `muster` (army share at which it stops Defending and charges at an open rift), `blockers` and `surgeRide`, all off when absent; `adapt` (seconds between looks at the opponent) and `counters`, a list of `{name, when, params}`: the first whose `when` (`towers`, `flying`, `ranged`, `melee` share of the army, `rushBefore`) fits is laid over the settings.
