/** Texts for tooltips, built from the data so they stay correct when values change. */
import type { FactionDef, GameData } from '../data/types';

const percent = (x: number) => `${Math.round(x * 100)}%`;
const list = (names: string[]) => (names.length ? names.join(', ') : 'nothing in particular');

export function unitTip(data: GameData, faction: FactionDef, id: string): string {
  const u = faction.units[id];
  const table = data.matchups.multipliers;
  const combat = Object.entries(faction.units).filter(([other]) => other !== faction.lodge.unit);
  const strong = combat.filter(([, o]) => table[u.attackType][o.armorType] > 1).map(([, o]) => o.name);
  const weak = combat.filter(([, o]) => table[o.attackType][u.armorType] > 1 && o.attack > 0).map(([, o]) => o.name);
  const extras = [
    u.flying && 'Flying',
    u.abilities?.heal && `Heals ${u.abilities.heal.amount}`,
    u.abilities?.splash && 'Splash damage',
    u.abilities?.leap && 'Leaps',
    u.abilities?.siege && `×${u.abilities.siege.multiplier} against buildings`,
    u.dodge && `${percent(u.dodge)} dodge`,
    u.canHitAir ? 'Hits air' : 'Ground only',
  ].filter(Boolean);
  return [
    `${u.name}: ${u.text}${u.limit ? ` At most ${u.limit} alive.` : ''}`,
    `HP ${u.hp}  ·  Attack ${u.attack} every ${u.attackInterval}s  ·  Range ${u.range}  ·  Speed ${u.speed}`,
    `${u.attackType} attack, ${u.armorType} armor`,
    extras.join('  ·  '),
    `Strong against: ${list(strong)}`,
    `Vulnerable to: ${list(weak)}`,
  ].join('\n');
}

export function spawnerTip(data: GameData, faction: FactionDef, id: string): string {
  const b = faction.spawners[id];
  return `${b.name}: trains one unit every ${b.spawnInterval}s. Building HP ${b.hp}.\n\n${unitTip(data, faction, b.unit)}`;
}

export function towerTip(data: GameData, faction: FactionDef, id: string): string {
  const t = faction.towers[id];
  const table = data.matchups.multipliers[t.attackType];
  const strong = data.matchups.armorTypes.filter((a) => a !== 'fortified' && table[a] > 1);
  return `${t.name}: ${t.attack} ${t.attackType} damage every ${t.attackInterval}s, range ${t.range}, HP ${t.hp}.\nStrong against ${list(strong)} armor.`;
}
