# Shardmarch

A 1v1 pixel-art auto-battler that runs in the browser. Raise buildings, let your armies march, and break the enemy keep.

**Play:** https://klingo.github.io/shardmarch/

## How it works

- Eight kinds of army building, placed freely on ten plots. They train units that march and fight on their own.
- Gold from your keep, Gold Mines and kills. Crystals from Gatherer Lodges, which use up building plots; gatherers fill the home deposit first, then the centre, then the enemy side.
- Attack types (blade, pierce, crush, magic) against armor types (cloth, leather, plate, stone, fortified).
- Unit research, building upgrades, towers and keep defences.
- Buildings gain veterancy and offer perks; losses charge commander powers.
- Up to three Shard Colossi, bought at the keep, march out past the rift when you are broken into.
- Three opponents. All follow the same rules and income as you.

From minute 15 (adjustable), a shard rift opens in the middle. Be there, or beyond it, with the enemy nowhere near, to charge it and summon monsters that fight for you. Leave it alone too long and wild ones erupt towards both keeps. Surges make the monsters stronger and every wave is larger. Ten minutes after the rift opens, Overrun begins: every eruption is stronger than the last.

Keys: `1`-`8` buildings, `G` lodge, `M` mine, `T`/`Y` towers, `Z`/`X`/`C` Defend/Advance/Charge, `Q`/`W`/`E`/`R` powers, `N` hire mercenaries, Shift-click buys every affordable level, `A`/`D` or arrows to scroll, `H` home, `V` match-ups, `Space` pause, `F` speed, `Esc` cancel.

## Development

Needs Node 22 or newer.

```
npm install
npm run dev      # play locally with live reload
npm test         # unit tests
npm run build    # type-check and build into dist/
```

## Game simulator

Plays matches between computer players without graphics, for tuning values and checking new factions.

```
npm run sim                                   # standard report: AI levels and scripted strategies
npm run sim -- --suite human                  # one score: Hard against the opponents in matches/pool.json
npm run tune -- --try variants.json -n 40     # compare settings for Hard against the same opponents
npm run tune -- --search general              # search for better ones (hours); see scripts/tune.ts
npm run sim -- --suite mono                   # one-building armies against Hard
npm run sim -- --a hard --b normal -n 40      # one pairing
npm run sim -- --units                        # add a per-unit efficiency table
npm run sim -- --show                         # show what each side built
npm run sim -- --fa kingdom --fb other        # faction against faction
npm run sim -- --override my-values.json      # try values without editing the data
npm run sim -- --workers 8                    # fewer processes (default: all threads but two)
```

An override file mirrors the data layout, for example:

```json
{ "factions": { "kingdom": { "units": { "footman": { "hp": 150 } } } } }
```

## Changing values or adding factions

See [src/data/README.md](src/data/README.md).

## Layout

| Folder | Contents |
|---|---|
| `src/sim` | The game rules: deterministic, no browser code |
| `src/data` | All balance values as JSON |
| `src/ai` | Computer opponents |
| `src/render`, `src/ui`, `src/audio` | Pixel art, interface and synthesised sound |
| `scripts` | Game simulator |

## Match logs

Download a match from the pause menu, the end screen or Records, then run `npm run replay -- <file>` for a minute-by-minute summary. Check out the commit named in the log first: a log only replays correctly on the version that recorded it.
