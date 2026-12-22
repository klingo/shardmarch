import type { Abilities, DefenseDef, GameData, UnitDef } from '../data/types';
import { type Game, HORDE, type SideState, type Structure, type Unit } from './types';

export interface UnitStats {
  def: UnitDef;
  hp: number;
  attack: number;
  range: number;
  speed: number;
  attackInterval: number;
  dodge: number;
  crit: number;
  critMult: number;
  regen: number;
  thorns: number;
  siege: number;
  /** Extra damage against flying units. */
  airDamage: number;
  abilities: Abilities;
}

export interface UnitKey {
  type: string;
  level: number;
  perks: string[];
  promoted: boolean;
  research?: Record<string, number>;
}

const cache = new WeakMap<SideState, { data: GameData; map: Map<string, UnitStats> }>();

interface Remembered {
  data: GameData;
  side: SideState;
  level: number;
  perks: string[];
  perkCount: number;
  promoted: boolean;
  research: UnitKey['research'];
  stats: UnitStats;
}

/**
 * What each unit was last given. Looked up several hundred million times in a long match, where building
 * the text key alone took most of the run. A unit's `research` is replaced, never edited in place.
 */
const remembered = new WeakMap<UnitKey, Remembered>();

export function unitStats(data: GameData, side: SideState, unit: UnitKey): UnitStats {
  const last = remembered.get(unit);
  if (
    last && last.data === data && last.side === side && last.level === unit.level && last.promoted === unit.promoted &&
    last.perks === unit.perks && last.perkCount === unit.perks.length && last.research === unit.research
  ) return last.stats;
  let entry = cache.get(side);
  if (!entry || entry.data !== data) {
    entry = { data, map: new Map() };
    cache.set(side, entry);
  }
  const key = `${unit.type}|${unit.level}|${unit.promoted}|${unit.perks.join(',')}|${Object.entries(unit.research ?? {}).join(';')}`;
  let stats = entry.map.get(key);
  if (!stats) entry.map.set(key, (stats = computeStats(data, side, unit)));
  remembered.set(unit, { data, side, level: unit.level, perks: unit.perks, perkCount: unit.perks.length, promoted: unit.promoted, research: unit.research, stats });
  return stats;
}

function computeStats(data: GameData, side: SideState, unit: UnitKey): UnitStats {
  const faction = data.factions[side.faction];
  const def = faction.units[unit.type];
  const mul: Record<string, number> = {};
  const add: Record<string, number> = {};
  const abilities: Abilities = { ...def.abilities };
  const apply = (e: { stat: string; op: 'add' | 'mul'; value: number }, times = 1) => {
    const into = e.op === 'mul' ? mul : add;
    into[e.stat] = (into[e.stat] ?? 0) + e.value * times;
  };

  for (const id of faction.research.units[unit.type] ?? []) {
    const level = unit.research?.[id] ?? 0;
    if (level) apply(faction.research.tracks[id], level);
  }
  for (const id of unit.perks) {
    const perk = faction.perks[id];
    perk.effects?.forEach((e) => apply(e));
    Object.assign(abilities, perk.abilities);
  }

  const v = data.rules.veterancy;
  const promoted = data.rules.promoted;
  const total = (stat: string, base: number) => (base + (add[stat] ?? 0)) * (1 + (mul[stat] ?? 0));

  if (abilities.heal) {
    const heal = abilities.heal;
    abilities.heal = {
      amount: total('healAmount', heal.amount) * (unit.promoted ? promoted.attack : 1),
      interval: heal.interval / (1 + (mul.healSpeed ?? 0)),
      range: heal.range + (add.range ?? 0),
      targets: heal.targets + (add.healTargets ?? 0),
    };
  }
  if (abilities.splash) abilities.splash = { radius: total('splashRadius', abilities.splash.radius) };

  return {
    def,
    hp: total('hp', def.hp) * (1 + v.hpPerLevel * (unit.level - 1)) * (unit.promoted ? promoted.hp : 1),
    attack: total('attack', def.attack) * (1 + v.attackPerLevel * (unit.level - 1)) * (unit.promoted ? promoted.attack : 1),
    range: total('range', def.range),
    speed: total('speed', def.speed),
    attackInterval: def.attackInterval / (1 + (mul.attackSpeed ?? 0)),
    dodge: Math.min(0.75, total('dodge', def.dodge ?? 0)),
    crit: Math.min(1, total('crit', def.crit ?? 0)),
    critMult: def.critMult ?? 2,
    regen: total('regen', def.regen ?? 0),
    thorns: total('thorns', 0),
    siege: total('siege', abilities.siege?.multiplier ?? 1),
    airDamage: total('airDamage', def.airDamage ?? 0),
    abilities,
  };
}

export interface DefenseStats extends Omit<DefenseDef, 'name' | 'sprite'> {
  thorns: number;
  /** Share of ranged damage kept out. */
  ward: number;
  /** Shot effects gained through perks. */
  abilities: Abilities;
}

/** Attack values of a tower or keep, including its upgrades, level and perks. */
export function defenseStats(data: GameData, game: Game, s: Structure): DefenseStats {
  const faction = data.factions[game.sides[s.side].faction];
  const def = s.kind === 'keep' ? faction.keep : faction.towers[s.type];
  const ups = s.kind === 'keep' ? faction.keep.upgrades : faction.towerUpgrades;
  const bonus = (id: string) => (s.upgrades[id] ?? 0) * (ups[id]?.value ?? 0);
  const perks = s.perks.map((id) => faction.perks[id]);
  const perked = (stat: string, op: 'add' | 'mul') =>
    perks.flatMap((p) => p.effects ?? []).reduce((n, e) => n + (e.stat === stat && e.op === op ? e.value : 0), 0);
  const level = s.level - 1;
  const v = data.rules.veterancy;
  return {
    hp: def.hp * (1 + bonus('hp')) * (1 + v.hpPerLevel * level),
    attack: def.attack * (1 + bonus('attack')) * (1 + perked('attack', 'mul')) * (1 + v.attackPerLevel * level),
    attackType: def.attackType,
    range: def.range + bonus('range') + perked('range', 'add'),
    attackInterval: def.attackInterval / (1 + bonus('attackSpeed') + perked('attackSpeed', 'mul')),
    projectile: def.projectile,
    targets: (def.targets ?? 1) + bonus('targets'),
    thorns: bonus('thorns'),
    ward: bonus('ward'),
    abilities: Object.assign({}, ...perks.map((p) => p.abilities ?? {})),
  };
}

export function structureMaxHp(data: GameData, game: Game, s: Structure): number {
  const faction = data.factions[game.sides[s.side].faction];
  if (s.kind === 'tower' || s.kind === 'keep') return defenseStats(data, game, s).hp;
  if (s.kind === 'spawner') return faction.spawners[s.type].hp * (1 + (s.upgrades.hp ?? 0) * faction.spawnerUpgrades.hp.value);
  if (s.kind === 'lodge') return faction.lodge.hp * (1 + (s.upgrades.hp ?? 0) * faction.lodge.upgrades.hp.value);
  return 1;
}

const monsters = new WeakMap<GameData, Map<string, UnitStats>>();

/** Monsters have no research or perks; they only grow with each wave. */
function monsterStats(data: GameData, type: string, wave: number, strength: number): UnitStats {
  let map = monsters.get(data);
  if (!map) monsters.set(data, (map = new Map()));
  const key = `${type}|${wave}|${strength}`;
  let stats = map.get(key);
  if (!stats) {
    const def = data.invasion.units[type];
    const { growth } = data.invasion;
    map.set(key, (stats = {
      def,
      hp: def.hp * growth.hp ** (wave - 1) * strength,
      attack: def.attack * growth.attack ** (wave - 1) * strength,
      range: def.range,
      speed: def.speed,
      attackInterval: def.attackInterval,
      dodge: def.dodge ?? 0,
      crit: 0,
      critMult: 2,
      regen: 0,
      thorns: 0,
      siege: def.abilities?.siege?.multiplier ?? 1,
      airDamage: 0,
      abilities: def.abilities ?? {},
    }));
  }
  return stats;
}

export const statsOfUnit = (data: GameData, game: Game, u: Unit) =>
  u.side === HORDE ? monsterStats(data, u.type, u.wave!, game.monsterStrength) : unitStats(data, game.sides[u.side], u);
