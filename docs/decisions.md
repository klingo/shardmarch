# Decisions

Newest changes go into the section they belong to; note the date when a decision is reversed or changed. Started December 2026.

## Game design (chosen by the owner)

- Title **Shardmarch**. "Shardfront" was dropped because another RTS uses it. A quick web search found no game with the new name; that is not a trademark check.
- Classic fantasy. Gold is the main currency, crystals the second.
- EXP gives **building veterancy with perks** plus **commander powers**.
- **Desktop first**; touch is not a goal.
- Target match length **10-15 minutes** (changed from 15-20 during the build).
- **Continuous** unit spawning, not waves.
- One army-wide **stance**: Advance, Defend (called Hold until 2026-12-18), Charge.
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

- **Shard Invasion** (2026-12-18, replaces the Shardstorm, which ended in draws): from minute 10 (adjustable), monsters come out of a rift in the middle, announced 60 seconds ahead and with a large centre-screen alert. Monsters pay no gold bounty. How they behave is described under Fight for the Rift.
- Tower slots are staggered so they can be clicked (2026-12-18).
- **Icons over text** (2026-12-18): attack and armor types, stats and upgrades are pixel icons; names move to tooltips. Perk choices keep their names.
- **Counter guide** (2026-12-18): the "?" button or V, and each unit's card, show what beats what.

- **Commander meter is a catch-up mechanic** (2026-12-18, replaces filling by kills): it fills when you lose units or buildings to units, towers or monsters, never to powers. It holds 500; each power has a cost and its own cooldown. **Reinforcements** (R, 250) brings a squad to the keep (see below) and is refused if that would pass the unit cap.
- The Wolf Den costs crystals, and Dire Wolves were weakened until Footmen beat them (2026-12-18). Keep at least one gold-only counter to every gold-only unit.
- Towers are dearer and stronger, and their upgrades cost gold only (2026-12-18).
- A free crystal trickle from the keep was tried and removed as too strong (2026-12-18). The Crystal Well upgrade that followed was replaced by the **Keep Crystal** (800 gold, was 500): a deposit between the Gold Mines, safe from everything, which brings one extra gatherer to the first lodge.
- **Crystals are worth more the farther out they are** (2026-12-18, the home crystals felt too weak next to the Keep Crystal). Crystals per load: keep 2, home 6, centre 18, enemy 24, so income per gatherer roughly doubles from keep to home to centre (about 0.15, 0.27 and 0.5 per second without upgrades). Each crystal shows its load, and crystal prices went up by about a quarter.
- **Clerics only heal**; they deal no damage (2026-12-18). The Smite perk became Far Prayer (healing reach).
- A maxed upgrade says "MAX" and keeps the button size.
- The invasion's badge shows its level, strength, both claim bars and who commands the monsters. The front-line bar has a stretch where the monsters are, in the commander's colour once claimed.
- Level-up perk choices appear beside the upgrade buttons, which have a fixed width.

- **Research belongs to the building it was bought at** (2026-12-18, replaces research applying to every unit of a type). It is correspondingly cheaper.
- **Faster, more fragile units with stronger upgrades** (2026-12-18): shorter training times, lower unit health and damage, unit cap 65, larger upgrade steps.
- **Defend means come home first**: units beyond the defence line walk back without fighting.
- Crystals show the player's gatherers and the room there; unit buildings show a training bar; a selected tower or keep lists all its stats.

- **Towers and the keep can be told whom to shoot** (2026-12-18): closest (default), furthest, most health or least health, so ranged attackers behind a front line can be reached. The AI leaves its towers on closest.
- **Reinforcements** (2026-12-18): 4 Footmen, 4 Shieldbearers and 8 Archers, promoted and fully researched.
- **Panels show all stats** of every building and its unit, with DPS (HPS for Clerics) per unit and the damage or healing actually done over the last 10 seconds.
- The training bar is a thin line that is never hidden behind buildings, crystal labels are small page text, and the Keep Crystal upgrade has its own row with icons.

- **Invasion delay** is chosen in the main menu: 10, 15 (default), 20 or 25 minutes. The simulator uses 15.
- **Version** on the main menu is major.minor from `package.json` plus the number of commits, so it rises with every change (2026-12-18).
- **Towers earn EXP** and offer perks at levels 2 and 3 (for example Fire Arrows), like unit buildings.
- **Damage and healing report** (B or the DPS button): totals per unit type and tower for both sides over the last 60 seconds. Healing counts health actually restored, including regeneration and life steal.
- **Keep health** sits large in the top corners and flashes while the keep is being hit. Powers are ordered cheapest first; powers and stances show their cooldown as a countdown.
- Hard switches its towers and keep to Furthest when ranged attackers stand behind a front line; Easy and Normal do not.
- Golem Forge costs 380 gold and 110 crystals. The AI keeps one plot free for its Gatherer Lodge (Normal used to fill all ten and never gathered).

- **Invasion: Fight for the Rift** (2026-12-18, replaces waves walking to both keeps, which rewarded staying home and decided every match). Monsters nest in the middle and only defend it; their ranged attackers outreach every unit so they cannot be kited. A new wave comes once two thirds of the last are dead. Each side has a claim bar, filled only by monsters its units kill (not towers, keep or powers). The first full bar commands the monsters: stage 1 for 90 s, stage 2 for 180 s with stronger monsters, stage 3 for good with further waves. After a claim the winner's bar empties and the loser keeps its progress.
- **Far crystals are locked** during the invasion to whoever does not command the monsters: gatherers stay on their own half and wait at the lodge if there is no room.

- **Playtest changes** (2026-12-18):
  - Achievements made harder: Lightning March is under 9 minutes on Normal or Hard (the owner's best was 10:32 on Normal), Sky Fire 25 units with one Meteor, Crystal Baron 6000 crystals.
  - The front-line bar rests in the middle until an army crosses it.
  - Frost Nova freezes solid for 4 seconds (no moving, attacking or healing) instead of slowing.
  - Clerics lost Mending (passive self-healing) and gained Quickening (heals more often). Healing amount and interval are written out on the building.
  - Demolish needs a second click. The main menu shows version, build day and commit. The Lodge shows a bar while replacing a gatherer.
  - Normal may build a third Gold Mine.
  - Invasion: the first claim needs 400 points and each later claim twice the one before. A claimed horde keeps getting waves until the claim ends.

- **Second playtest round on the Rift** (2026-12-18):
  - Invasion starts at minute 15 by default (the simulator too). Claims last 45 s, then 75 s, then for good.
  - A cleared field gets its next wave at once. Monster strength rises only with wild waves, not with claim reinforcements (level 15 made the second wave unbeatable), and by less per level.
  - Hard no longer waits at its towers during the invasion.
  - Each tower or building of a type already owned makes the next one cost 1.5 times more. Gold Mines are exempt (owner's choice).
  - Targeting "Least HP" became "Ranged first". Attack multipliers stay as they are.
  - Keep: Thick Walls gives +50% per level, Arrow Shutters cuts ranged damage, and a Repairman (who cannot be harmed) mends buildings not under attack, keep first and towers last. Chosen over passive regeneration because it can be seen and has an order.
  - Lodge upgrade Recruiting replaces lost gatherers faster.
  - Wolf Den costs no crystals; wolves pounce up to 130 range over the front line, onto ranged units first (the owner's idea).

- **Repairman, pounce and match logs** (2026-12-18):
  - The Repairman is a unit that can be killed (replaced after 30 s). He flees when hit or when the building he is mending is attacked. 8 HP per second per level (was 25) and much dearer. His upgrade sits in the keep's second row with the Keep Crystal.
  - Wolf pounces are drawn as an arc.
  - **Match logs:** the pause menu, end screen and Records offer the last match as a small file (seed and commands). `npm run replay -- <file>` summarises it minute by minute. Use it on the owner's matches before changing balance on their impressions. A log only replays correctly with the game version it was recorded on.

- **After the owner's first match log** (2026-12-18, lost on Normal):
  - Home crystals moved closer, so that a fully range-upgraded tower (arrow or arcane, any slot) covers them and a new one does not. This replaces the earlier choice to keep them out of tower range.
  - Wolf Den costs 15 crystals again, so it cannot be an opening building.
  - Aviary and Golem Forge swapped places: the Forge is the last card (key 8).
  - What the log showed: economy before army (3 army buildings at 3:00 against 8), units walking out one at a time without Defend, almost no crystals because gatherers died on the way, and thousands of unspent gold.

- **Gatherers avoid danger** (2026-12-18): they wait at the lodge while an enemy fighter is within 60 of their crystal or anywhere between it and their side, and the crystal is labelled "unsafe". Constant deaths had left a pinned player with no crystals.

- **Shard Colossus** (2026-12-19), a one-time catch-up against the snowball the owner reported:
  - 4000 gold at the keep, once per match. Wakes when its side first loses an army building or its keep falls below 75%, or at once if that has happened. Trigger chosen by the owner over 50% keep health, which comes too late.
  - Sends a shockwave through enemies on its half, never crosses the middle, crumbles within 45 s, cannot be frozen, earns no claim points.
  - **Measured with the first version** (1000-damage shockwave): it delayed but did not turn computer matches around; the side using it won none. Not re-measured with the stronger shockwave.
  - Normal and Hard buy it after 8 minutes, from spare gold only. Saving up for it (first version) starved Hard's army and made it easy to beat.

- **Playtest round after the Colossus** (2026-12-19; owner beat Hard easily, "something is missing"):
  - The Colossus shockwave now destroys every enemy fighter on its half (golems survived 1000 damage). It rises from the ground with rings, shake and sound, and each blow rears up and slams.
  - Golem healing looked too high next to Clerics. It is self-repair, which the owner wants counted in the report; whether the regeneration itself is too strong is an open item.
  - Invasion: first claim needs 1500 points (was 400), each later one 1.6 times more, and the first wave is monster level 6.
  - Hard: keeps two Lodges at most, mixes and counters more strongly, and trades a duplicate building for one Golem Forge when crystals allow. It beat the previous Hard in 24 of 30 computer matches; not yet judged by a person.
  - Faction portraits beside the main menu (yours left, opponent right) with a description tooltip. One faction so far.

- **Weaker self-repair** (2026-12-19, agreed by the owner): Mending gives 1.5 HP/s per level (was 2.5, also affects Shieldbearers) and Living Stone 5 (was 10), so a Golem tops out at 9.5 HP/s instead of 17.5. Playtested: feels better, still sometimes a bit hard to counter.
- **After the second match log** (2026-12-19, lost on Hard at 24:01): one enemy Chapel had built up 26 Clerics, each healing 3 allies for up to 36 HP every 0.84 s, all on the same most-hurt ones; Meteor and four towers could not kill anything.
  - An ally takes at most one unit heal per second (`healGap`), at most 8 Clerics live per side (`limit`), and Healing Circle adds 1 target instead of 2.
  - Gryphon Rider shoots (range 60, pierce) instead of striking at 18: it died too fast and the Aviary was barely used.
  - Stat icons are 15 px instead of 18.
  - Playtest: Gryphon and Golem feel better, keep them for now; Clerics still unkillable.
- **After the third match log** (2026-12-19, lost on Hard at 20:17):
  - Clerics could not heal Clerics (reversed the same day, below), base HP 55 (was 62), Meteor 200 (was 120). Meteor must kill a fully upgraded Cleric (owner's rule; a test checks it).
  - Stances are ordered Defend, Advance, Charge, on keys Z, X, C.
  - On Defend, ranged units and healers go behind the towers (`rangedHoldX`) and leave that spot only for enemies behind them.
  - Towers can buy Arrow Shutters, priced like Thornwall in gold.
  - When a claim ends, monsters with a unit in sight stay there and attack both sides' units, with normal range; running back to the nest gave the winner free kills. The others walk back to the nest and fight whoever reaches them on the way (owner, later on 2026-12-19).
  - Clerics heal each other in full again (owner's choice; a quarter share was tried for a few minutes).
  - Magic does x2 against stone (was 1.5), which makes Golem against Pyromancer about even. To be decided again after the next playtest.
  - A Wolf Den research that cuts healing was proposed; the owner declined for now, Clerics felt balanced in the next playtest.
- **After the fourth match log** (2026-12-19, won on Hard at 25:34): Clerics died normally and x2 magic felt right. The third claim took four and a half minutes, with monsters up to level 40 sitting in the middle like a wall.
  - Once two claims are over, wild monsters march on both keeps in waves that keep coming (`finalContest`), until someone claims them for good. The points needed are unchanged: the last claim should feel like a reward.
  - Monsters grow by 6% health and 4% attack per level (was 8% and 5%).
  - "MAX" sits below the level squares again.
- **Fifth playtest round** (2026-12-19):
  - The keep shoots at 3 enemies, upgradable to 5 and 7 (More Archers). 1, 3 and 5 was tried for one version and changed by the owner the same day.
  - The faction portraits on the main menu are a third smaller.
  - Keep upgrades shared with towers are listed in the towers' order; only the keep's own row stays cheapest first.
  - Waves only grow (level and number) once the last wild monster has been beaten; they start at 3 and gain 2 per level, up to 24. Replaces refilling at a third left.
  - With no first claim after 2 minutes (`marchAfter`), the monsters march on both keeps: an Easy opponent could not kill one in the nest.
  - On Easy, monsters have 60% health and attack (`strength`).
  - The mute button has speaker icons and a fixed size; an X read as "close".
  - The keep and towers list Arrow Shutters in their stats; the Lodge no longer counts waiting gatherers at a crystal.
  - Invasion: the first claim needs 2200 points (was 1500). The owner found it less fair and exciting than wanted.
  - Colossus costs 3000 gold (was 4000): the owner could not afford it in the match. Keep upgrades are listed cheapest first.
- Wall building, the boons and the shard altar are on hold (2026-12-19).

- **Sixth playtest round** (2026-12-19, won on Hard at 19:31; Hard never bought the Colossus and Defended for long stretches):
  - Mercenaries (owner's pick of the gold sinks): 4 Footmen, 4 Archers and 2 Pyromancers, promoted and fully researched, for 1000 gold, half again more each time, 45 s apart. Key N. The computer hires them with spare gold once its plots are full.
  - Hard Defends only below 40% of the enemy's army (was 60%) and from minute 8 puts 20% of what it earns aside until it can buy the Colossus (owner's idea, replaces a fixed 12 gold per second tried for one version). It buys it in nearly every long match and is about even with the previous Hard (31.5 of 64 against the fixed rate).
  - Making Hard clearly stronger is still open: tower timing, economy, unit mix, Lodge timing and Meteor use changed nothing beyond luck.
  - Tried and rejected: Defending until regrouped (won 30-37%), and replaying the owner's build orders as a benchmark (orders that cannot react always lose).
  - A countdown in the invasion badge shows when a claim ends.
  - Menu portraits have "You" and "Opponent" above smaller pictures; the mute icon is 80% of its size; the Gryphon's perk plume, which floated as a white square, is gone.

- **Seventh playtest round** (2026-12-19, won on Hard at 24:41; "still too easy"):
  - **Claims have no duration** and give a separate horde. Misread; corrected below.
  - Claimed monsters give no claim points, stay claimed until killed, and the claim bars are hidden while a side is in control.
  - Wild monsters march on both keeps if not claimed in time.
  - Monsters start at level 1 in larger waves (values under the monster rules below).
  - Ranged units train more slowly (Archery Range 22 s, Chapel 30 s, Mage Tower 31 s) and melee faster (Barracks 13 s, Bulwark Hall 18 s, Wolf Den 12 s). The owner does not want hard caps in general; whether to drop the Cleric limit of 8 is open.
  - Healing Rain heals 24/s (was 14) and Frost Nova lasts 5 s with radius 70; both cool down longer (45 s and 60 s).
  - Hard attacks in force when the enemy army is weak (Charge, Reinforcements, Mercenaries), researches what counters the enemy, and saves its meter from lesser spells (`opportunist`).
  - Measured: the new Hard won 31.5 of 64 against the previous one, so it is not clearly stronger.

- **Hold the Rift** (2026-12-20, owner's choice; replaces every earlier monster and claim rule above, including Fight for the Rift). Claiming by kills punished the winner: once monsters marched, the half you did not face walked to the enemy, who collected the points.
  - A rift opens in the middle at the invasion time. A side's hold is the value of its fighters at it or beyond it, so pushing on never loses it.
  - More hold than the enemy pushes a tug-of-war meter; a full meter is a **surge**: monsters that fight for that side until killed, spawned at the rift, marching only at the enemy. Each surge a side has had makes its next charge 1.25x longer.
  - 40 s without monsters: wild ones **erupt** and march on both keeps.
  - Every wave is a level stronger. Far crystals belong to the side of the latest surge.
  - A match ends within 10 minutes of the rift opening, through these rules alone (owner's rule). `hardEnd` is only a safety limit.
  - Proposed alternatives not chosen: a stationary Rift Titan, mirrored waves.
- **After the fifth match log** (2026-12-20, lost on Hard at 19:24; Hard is not to be strengthened for now): the owner was pinned from about minute 6, with home crystals unsafe for minutes on end (100% of minutes 9-12) and about 35 crystals a minute against 600.
  - Cut-off gatherers now dig at the keep instead of waiting at the lodge.
  - Keep Crystal has 3 levels (800, 1200, 1800 gold), each a slot and a gatherer, with a load of 4 (was 2).
  - Shift-click buys every affordable level. Toasts warn when gatherers are cut off and when the commander meter is full.
  - An earlier rift (minute 10 by default) was offered and not chosen.
- **Shard Colossus up to three times** (2026-12-20): 3000, 4500, 6750 gold, one at a time. A later one needs a new blow after the previous died (building lost, or keep hit below 75%) - our reading; without it the next would wake at once on a swept half.
- **Area damage is either ground or air** (2026-12-20, owner's rule): splash and piercing shots only hurt units on the same layer as the one aimed at. Meteor hits the ground only. Archers, Pyromancers and Gryphon Riders still target flyers. (The Colossus no longer clears everything, see below.)

- **After the sixth match log** (2026-12-20, won on Hard at 19:11; owner expects to lose 3 of 4 against Hard):
  - **Cut-off gatherers wait at the lodge** again; the Keep Crystal must be bought first (reverses "dig at the keep" above, which gave a free crystal income to both sides, bug found by the owner). It brings **no extra gatherer** any more, only a safe place per level, used when the other crystals are full, cut off or locked. Priced 500, 800, 1200 gold (was 800, 1200, 1800; 300, 500, 800 for a few hours, the owner chose the middle).
  - Archers shoot a flyer in range before anything on the ground (`prefersAir`), against Meteor no longer hitting air.
  - **A destroyed tower leaves its plot in ruins for 60 s** (`towerRebuild`); demolishing a tower hit in the last 5 s counts as destroyed. Hard had rebuilt towers 19 times and bought about 70 tower upgrades, half its income.
  - **Colossus**: lasts 60 s (was 45), attack 450 (was 320), marches out to 40 past the rift's ground, and no longer destroys everything on waking (the shockwave and `stall` are gone).
  - **Surge meter and eruption timer pause while a surge's monsters live** and start again when they are dead. The meter kept charging during a surge.
  - Panel: a unit building's unit and research sit at the bottom, its own upgrades at the top; the live damage rate is gone; Demolish is set apart.
  - **Tuning Hard** (see Current balance): `npm run sim -- --a log:<match file> --b hard` plays the purchases of a recorded match as a stand-in for a person, with the computer's perks, powers and stance. It is one yardstick, not the only one: Hard is also checked against Normal, the scripted opponents and the one-building armies. Under the old crystal rule your build order beat the previous Hard 40 of 40 times, which matched your report; the free digging was part of why.
  - Hard likes Barracks half as much (`aiWeight` 0.5): Footmen did about 100 damage each, Pyromancers 1600 and Golems 1500 in simulated matches. It now beats the build orders of four recorded matches 77%, 82%, 37% and 92% of the time (the previous Hard: 62%, 90%, 47% and not measured). Tried and not kept, as no better or worse within noise: a tower budget, buying the Keep Crystal when cut off, saving more for the Colossus, a minimum time between stances, a second Golem Forge. Without the Colossus Hard did worse. The settings (`towerBuys`, `towerUpgrades`, `safeCrystals`, `stanceEvery`) stay in the code, off.
  - Counter table (`unitCounters`): Pyromancers beat Footmen and Shieldbearers and lose only to Wolves; the Gryphon Rider beats every other unit and nothing beats it. The Gryphon counter is Archers with Reach research (see below).

- **Gryphon counter** (2026-12-20, measured): at equal value, 20 plain Archers lose to 8 Gryphons (1 left), but with Reach 3 they win with 10 left, and with Reach and Weapons 3 with 18 left. Archers that shoot flyers first are enough; no change to range or stats. The counter guide uses unresearched units, so it still shows the Gryphon unbeaten.

- **Flyer Hunter** (2026-12-20, owner's idea): a fourth-to-fifth Archer research track, +5% damage to flying units per level (15% at level 3). Measured with fully researched armies, 4 seeds each: 20 Archers against 8 Gryphons, no perks, Archers win 1 of 4 without it and 3 of 4 with +5% or more; Piercing Shot and Volley against Steel Bolts and Evasive Flight, 0, 1, 2 and 3 of 4 at +0, 5, 10 and 15%; Eagle Eye and Volley against Swift Wings and Thunder Strike, Gryphons win at every level, which makes that Gryphon perk pair the outlier. With 10 Footmen on each side the Gryphons all die, but the Archers' side only keeps units with +10% or more. The computer buys it only when the enemy has flyers.

- **Gryphon perks toned down slightly** (2026-12-20, owner's call, "not too much yet"): Swift Wings +15% speed and attack speed (was 20%), Thunder Strike splash radius 15 (was 18). Effect is small: in the fully upgraded 20 Archers against 8 Gryphons test, Swift Wings and Thunder Strike leave 5 to 5.5 Gryphons (was 5.3 to 6) and still win at every Flyer Hunter level. The rest of the Gryphon's strength is its research (30% dodge, crit, health) and 14.5 attack at range 60; the next lever if it is still too strong.

- **Dodge research +8% per level** (2026-12-20, owner's call, was 10%; shared by Wolves and Gryphons). Same test as above, 4 seeds each: 20 Archers against 8 Gryphons without perks, the Archers now win 4 of 4 with Flyer Hunter +5% or more (2 of 4 without); Piercing Shot and Volley against Steel Bolts and Evasive Flight, 4 of 4 at +10%; Eagle Eye and Volley against Swift Wings and Thunder Strike is still lost without Footmen (about 5 Gryphons left), but with 10 Footmen each every Gryphon dies. To be replayed by the owner.

- **After the seventh match log** (2026-12-20, lost on Hard at 24:52; owner's changes): the rift is shut while a surge lives (hold shown as 0, meter 0, eruption timer stopped); **a side only charges the meter while the other has no unit at the rift** (one unit stops it; was a share of the difference); Frost Nova lasts 10 s (was 5); the Colossus' blows strike ground and air alike , the only exception to the layer rule. Findings: Hard's Colossus woke at 20:00 and the owner's army fell from about 45 units to 20 in 30 s, no surge for the owner after 19:13, then three enemy surges (levels 9 to 11, 50 to 67 monsters). The owner had 3000 to 6300 gold unspent and a full commander meter from 15:30 to 20:00; mercenaries were first hired at 24:04. Hard's Colossus and Frost were its best moments; its gatherers died 12 to 24 a minute from 16:00 and it still held on.

- **Idle nag and Frost against the Colossus** (2026-12-21, owner's choice): a toast every 90 s once the commander meter has been full, or mercenaries affordable, for 45 s; Frost Nova slows a Shard Colossus to half speed and half attack speed (`rules.colossus.frostSpeed`) instead of nothing. Eruption growth stays as it is for now.

- **Playtest fixes after the 21 Dec match** (2026-12-22, owner's list; won on Hard at 25:01):
  - Counters changed in real fights, so the guide follows: Archers deal +40% to flyers (unit field `airDamage`) and now beat the Gryphon Rider; the Golem has 700 HP (was 780) and loses to Pyromancers, which are unchanged; Shieldbearers hit for 10 (was 5) and crush does x1 against leather (was 0.75), so they beat Wolves. Side effects: the Golem is weaker against everything, Golems and monster Brutes hit leather harder.
  - Units' shots leave from their weapon and end at the target's middle; towers and keeps shoot as before.
  - Frost Nova: 6 s (was 10), and only those caught as it starts are frozen.
  - Rubble with a countdown marks a destroyed tower's plot on both sides.
  - Colossus: 30 s (was 60), because it arrives after 22-28 s. Golem-heavy or all-promoted armies hold it for 31-42 s, so against those it crumbles short.
  - The rift is purple while both sides stand there.
  - **Monster levels** (replaces "every wave is a level stronger" and the 10-minute rule's mechanism): a surge raises the level (every `surgesPerLevel` surges, 1 for now); eruptions repeat the level with more monsters, every 25 s of quiet (was 40). 10 minutes after the rift opens **Overrun** begins: every eruption is a level stronger without limit, and a living surge no longer holds eruptions back. The rift panel counts down to it. A match no longer has to end within those 10 minutes, but soon after.
  - Measured (80 mirrors each, rift at 15): Hard against Hard takes a median 28 minutes, the longest 30 (5 minutes into Overrun); Normal against Normal 12.7. Idle players fall about 3 minutes after the rift opens (4 on Easy), long before Overrun.

- **A harder Hard** (2026-12-22, agreed 2026-12-21; no bonus income or special rules):
  - Yardstick: `sim --suite human`, one score against `matches/pool.json` (build orders of three recorded matches, Hard as it was, Normal, the scripts, computer players keeping to one kind of army). Current-version match logs go in `matches/`.
  - **Hand-written rules did not help on their own**, each measured against the pool: hiring mercenaries despite the Colossus fund, releasing the fund when attacked, no Lodges while attacked, spending floating gold late, holding back for an opening strike at the rift, mustering before a charge, Meteor on few blockers, riding surges. All are switches in the strategist settings.
  - **Searched settings did** (`npm run tune`, `scripts/search.ts`): Gold Mines and the Lodge much sooner, Meteor on 2 enemies, sloppier building choices, fewer Golem Forges, and mustering before a charge.
  - **Hard adapts**: every 20 s it looks at the enemy's buildings and units and, after seeing the same kind twice, switches settings; for 2 minutes it then replaces buildings that no longer fit, upgraded ones too. One counter-strategy is kept, against an army at least 80% melee (it also uses the opening strike, the Meteor rule and spending the fund when attacked). Adapting Hard beats non-adapting Hard in 77.5% of 200 matches.
  - Counters not kept: against flyers (the general setting already won about 95%, and every trigger tried made the score worse or no better), and against towers (the search found nothing beyond the general setting). Melee triggers of 50% and 65% switched against the wrong armies.
  - Score: 64.4 before, 89.0 after. The settings were searched against this very pool and recorded build orders cannot react, so the figure flatters Hard. Only a playtest can say how it feels.

## Technical

- Canvas 2D world, HTML overlay, no engine. Deterministic simulation at 20 ticks per second with seeded randomness, shared by game, AI and simulator.
- Art is character grids and rectangle drawing in `src/render`; sound is synthesised in `src/audio`.
- Settings, achievements and match history are in `localStorage`. No mid-match saving.
- Buildings and towers are drawn half transparent while a unit is behind them; units were otherwise hidden completely.
- Looks are data: perks have a `look` object, research tracks and upgrades a `look` name, drawn by `src/render/looks.ts`.
- Tower range was raised for the compact base; tower and keep HP and attack were lowered to compensate.
- Faction folders are discovered automatically; the menu has no faction picker yet.
- **No AI look-ahead or Web Worker** (changed from the plan). A look-ahead for stances was built and removed: Hard won 31% against Normal with it and 81% without.
- Hard's settings come from an evolutionary search against the opponent pool (since 2026-12-22; tuned by hand before). `data/ai.json` holds the result.
- Keeps can fire at several enemies at once (`targets`), added because matches ended after 3-4 minutes. Since 2026-12-19 it has to be bought.
- Monsters are a third owner (`HORDE`, side 2) in the simulation; `game.sides` only holds the two players. A surge monster has `loyal`. The rift's state is `game.rift`; numbers are in `src/data/invasion.json`.
- Unit-wise counters are not hand-written: `src/sim/duel.ts` fights equally valuable groups and reads off the result, so they follow the stats.
- The computer counts units at the rift for more when aiming powers. No stance is forced while the rift is open.
- Monsters deal mostly crush and magic damage; with blade damage, plate-armoured single-building armies (Footmen, Shieldbearers) won most matches.

- **Simulator speed** (2026-12-20, i9-13900K): workers run at above-normal priority on Windows, because at normal priority they stayed on the efficiency cores, and use all threads but two (was at most 6). Unit stats are remembered per unit (building the cache key took 62% of a run). Together about 9x on long matches. A GPU was ruled out: the simulation is branching TypeScript. Run one `sim` at a time; each already uses the whole machine.

## Current balance

Simulated, so only an indication of how it plays for a person.

| Matchup | First side wins |
|---|---|
| Hard vs Normal (20 matches) | 100% |
| Normal vs Easy (20 matches) | 100% |
| Hard vs rush, greed, turtle (20 each) | 100% |
| One building type only vs Hard (10 each) | 0% |
| Adapting Hard vs non-adapting Hard (200) | 77.5% |

Against the pool (`--suite human -n 40`), Hard before and after 2026-12-22:

| Opponent | Before | After |
|---|---|---|
| Build order, match of 21 Dec | 45% | 93% |
| Build order, match of 20 Dec 22:31 | 50% | 75% |
| Build order, match of 20 Dec 16:54 | 90% | 93% |
| Hard as it was | 40% | 75% |
| Ranged army | 68% | 100% |
| Flyer army | 28% | 95% |
| Tower player | 95% | 100% |
| Melee army, early army, Normal, rush, turtle, greed | 100% | 100% |
| Score (weighted) | 64.4 | 89.0 |

With Hold the Rift (2026-12-20), Hard against Normal typically takes about 11 minutes, and matches against Easy or the scripted opponents about 7, below the 10-15 minute target. With Overrun (2026-12-22), 80 mirrors: Hard against Hard with a rift at 15 takes a median 25.0 minutes (longest 29.1), at 10 minutes 20.0 (longest 24.0); Normal against Normal about 12.5 either way. In 80 Hard mirrors before the 2026-12-22 settings the left side won 37, and the side with the first surge won 47. The first version had the left side winning only 27, because alternating wave types sent each keep a different mix; eruptions now send mirrored halves. `sim` swaps sides, so it cannot show a side bias.

## Open items

- The playtest fixes and the harder Hard of [plan-2026-12-21.md](plan-2026-12-21.md) are untested by a person. Asked for: 3-5 Hard matches with their logs, then add them to `matches/` and search again. Stage 5 of the plan waits for that.

- Late-game gold has nowhere to go (27,000 unspent in one match; the owner finds income itself fine, 2026-12-19). Gold sinks were proposed, none agreed yet.

- Owner feels something is missing. Proposed (2026-12-19), not agreed: a choice of one of three boons every few minutes, and a shard altar in the middle worth fighting for before the invasion.

- **Wall building**: asked for a proposal only (2026-12-18), not to be built until the owner agrees. Proposed: a barrier on a few fixed spots in front of the towers that blocks enemy walkers until destroyed, lets own units and all shots pass, and does not stop flyers.

- **Hold the Rift**, the three Colossi (now walking out past the rift), the Keep Crystal as a fallback only, tower ruins, the paused surge meter and area damage by layer (2026-12-20) are untested by a person, as are the slower ranged and faster melee training and the stronger Healing Rain and Frost Nova.

- Hard was reported too easy before the 2026-12-22 work; the 2026-12-20 changes (crystal rule, tower ruins, fewer Footmen) make it beat recorded human build orders far more often in simulation, but only a person can say. Pyromancers have only Wolves. Also open: whether to drop the Cleric limit of 8.

- The owner found Hard "too easy" in the latest match (2026-12-19), so the Colossus was never needed and is still untested.

- Shard Golem: since 2026-12-22 the Gryphon Rider and the Pyromancer beat it in the duel table.

- From the owner's playtests still to hear: whether being pushed back to the towers is now recoverable (the Colossus is still untested). Match length is good apart from the Cleric wall; icons are understandable.
- Not yet checked: sound by ear, browsers other than Chromium, every upgrade through the interface.
- Ideas not built: faction picker, second faction.
