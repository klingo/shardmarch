import type { FactionDef, GameData, UnitDef } from '../data/types';
import { statsOfUnit, unitStats, type UnitStats } from '../sim/stats';
import { type Game, HORDE, type Side, type Unit, isCivilian } from '../sim/types';

export interface Profile {
  stats: UnitStats;
  weight: number;
}

const mult = (data: GameData, a: string, b: string) => (data.matchups.multipliers as Record<string, Record<string, number>>)[a][b];

export const damagePerSecond = (s: UnitStats) =>
  (s.attack / s.attackInterval) *
    (1 + s.crit * (s.critMult - 1)) *
    (s.abilities.splash ? 1 + s.abilities.splash.radius / 25 : 1) *
    (s.abilities.pierce ? 1.4 : 1) +
  (s.abilities.burn?.dps ?? 0);

export const toughness = (s: UnitStats) => (s.hp / (1 - s.dodge)) * (1 + s.regen / 40) * (s.abilities.lifesteal ? 1.3 : 1);

const canHit = (a: UnitDef, b: UnitDef) => !b.flying || a.canHitAir;
const airBonus = (a: UnitStats, b: UnitStats) => (b.def.flying ? 1 + a.airDamage : 1);

export const baseStats = (data: GameData, game: Game, side: Side, type: string): UnitStats =>
  unitStats(data, game.sides[side], { type, level: 1, perks: [], promoted: false });

/** What a side is fielding and training, as weighted unit profiles. */
export function armyProfile(data: GameData, game: Game, side: Side): Profile[] {
  const s = game.sides[side];
  const faction = data.factions[s.faction];
  const weights: Record<string, number> = {};
  for (const b of s.plots) {
    if (b?.kind !== 'spawner') continue;
    const type = faction.spawners[b.type].unit;
    weights[type] = (weights[type] ?? 0) + 3;
  }
  for (const u of game.units) if (u.side === side && !isCivilian(u)) weights[u.type] = (weights[u.type] ?? 0) + 0.5;
  const profiles = Object.entries(weights).map(([type, weight]) => ({ stats: baseStats(data, game, side, type), weight }));

  // Shortly before and during an invasion, the monsters are a threat to prepare for as well.
  const inv = data.invasion;
  if (game.time < inv.start - 180) return profiles;
  const total = profiles.reduce((n, p) => n + p.weight, 0) || 1;
  const monsters = inv.waves.flat();
  return [
    ...profiles,
    ...monsters.map((type) => ({
      stats: statsOfUnit(data, game, { side: HORDE, type, wave: 1 } as Unit),
      weight: total / monsters.length,
    })),
  ];
}

/** Above 1 when the unit tends to win against the given army. */
export function matchup(data: GameData, unit: UnitStats, army: Profile[]): number {
  // Healers do not fight, so there is nothing to counter with them.
  if (!unit.attack) return 1;
  let total = 0;
  let weight = 0;
  for (const e of army) {
    let offense = canHit(unit.def, e.stats.def)
      ? (damagePerSecond(unit) * mult(data, unit.def.attackType, e.stats.def.armorType) * airBonus(unit, e.stats)) / toughness(e.stats)
      : 0;
    let defense = canHit(e.stats.def, unit.def)
      ? (damagePerSecond(e.stats) * mult(data, e.stats.def.attackType, unit.def.armorType) * airBonus(e.stats, unit)) / toughness(unit)
      : 0;
    if (unit.range > e.stats.range + 30) defense *= 0.7;
    offense += 0.01;
    defense += 0.01;
    total += e.weight * Math.log(Math.sqrt(offense / defense));
    weight += e.weight;
  }
  return weight ? Math.exp(total / weight) : 1;
}

/** Raw fighting power a spawner adds per gold spent. */
export function spawnerStrength(data: GameData, game: Game, side: Side, id: string): number {
  const faction: FactionDef = data.factions[game.sides[side].faction];
  const def = faction.spawners[id];
  const s = baseStats(data, game, side, def.unit);
  const healing = s.abilities.heal ? (s.abilities.heal.amount / s.abilities.heal.interval) * s.abilities.heal.targets : 0;
  const reach = 1 + Math.min(s.range, 100) / 160;
  const power = Math.sqrt((damagePerSecond(s) + healing) * toughness(s)) * reach;
  return power / def.spawnInterval / Math.sqrt(def.gold + 2 * def.crystals);
}

/** Value of the living army, used to compare strength. */
export function armyValue(data: GameData, game: Game, side: Side): number {
  const faction = data.factions[game.sides[side].faction];
  let v = 0;
  for (const u of game.units) {
    if (u.side === side && !isCivilian(u)) v += faction.units[u.type].value * (u.promoted ? 1.5 : 1) * (0.3 + 0.7 * (u.hp / u.maxHp));
  }
  return v;
}
