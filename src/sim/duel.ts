/** Which unit beats which, found by letting equally valuable groups fight it out. */
import type { GameData } from '../data/types';
import { createGame } from './create';
import { unitStats } from './stats';
import { step } from './step';
import type { Game, Side, Unit } from './types';

export interface Counters {
  beats: string[];
  losesTo: string[];
}

/** Total unit value on each side, so that cheap units come in larger numbers. */
const BUDGET = 240;
/** Lead in surviving value needed before a fight counts as a counter. */
const MARGIN = 0.2;

function squad(data: GameData, game: Game, side: Side, type: string): Unit[] {
  const faction = data.factions[game.sides[side].faction];
  const def = faction.units[type];
  const count = Math.max(1, Math.round(BUDGET / def.value));
  const { hp } = unitStats(data, game.sides[side], { type, level: 1, perks: [], promoted: false });
  const facing = side === 0 ? 1 : -1;
  return Array.from({ length: count }, (_, i): Unit => ({
    id: game.nextId++, side, type, hp, maxHp: hp, radius: def.radius ?? 4,
    x: data.rules.field.width / 2 - facing * (60 + (i % 4) * 9),
    y: 15 + ((i * 29) % 70),
    home: 0, level: 1, perks: [], promoted: false,
    cooldown: 0, healCooldown: 0, leapCooldown: 0, targetId: 0,
    slowUntil: 0, slowFactor: 0, burnUntil: 0, burnDps: 0, burnHome: 0,
    attackedAt: -99, struckAt: -99, moving: false, facing,
  }));
}

/** Share of its starting strength each side has left. */
function duel(data: GameData, factionId: string, a: string, b: string, seed: number): [number, number] {
  const game = createGame(data, { seed, factions: [factionId, factionId] });
  const squads = [squad(data, game, 0, a), squad(data, game, 1, b)];
  game.units.push(...squads[0], ...squads[1]);
  const alive = (side: number) => squads[side].filter((u) => u.hp > 0);
  for (let i = 0; i < 60 * data.rules.tickRate && alive(0).length && alive(1).length; i++) step(data, game);
  return [0, 1].map((side) => alive(side).reduce((n, u) => n + u.hp / u.maxHp, 0) / squads[side].length) as [number, number];
}

const cache = new WeakMap<GameData, Map<string, Record<string, Counters>>>();

/** Healers and gatherers are left out: they are not meant to fight alone. */
export function unitCounters(data: GameData, factionId: string): Record<string, Counters> {
  let byFaction = cache.get(data);
  if (!byFaction) cache.set(data, (byFaction = new Map()));
  const known = byFaction.get(factionId);
  if (known) return known;

  const faction = data.factions[factionId];
  const fighters = Object.keys(faction.units).filter((id) => id !== faction.lodge.unit && !faction.units[id].abilities?.heal);
  const result: Record<string, Counters> = Object.fromEntries(fighters.map((id) => [id, { beats: [], losesTo: [] }]));
  fighters.forEach((a, i) => {
    for (const b of fighters.slice(i + 1)) {
      let lead = 0;
      for (const seed of [1, 2]) {
        const [left, right] = duel(data, factionId, a, b, seed);
        lead += (left - right) / 2;
      }
      if (Math.abs(lead) < MARGIN) continue;
      const [winner, loser] = lead > 0 ? [a, b] : [b, a];
      result[winner].beats.push(loser);
      result[loser].losesTo.push(winner);
    }
  });
  byFaction.set(factionId, result);
  return result;
}
