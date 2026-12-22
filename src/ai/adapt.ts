/**
 * Choosing the computer's settings by what the opponent has. It reads only what a player can see: the
 * enemy's buildings, towers and units. The kinds of army and the settings against them are in `ai.json`.
 */
import type { CounterStrategy, GameData, StrategistParams } from '../data/types';
import { type Game, isCivilian, type Side } from '../sim/types';
import { baseStats } from './evaluate';

/** The first kind of army that describes this side, or undefined for none of them. */
export function recognise(data: GameData, game: Game, side: Side, counters: CounterStrategy[]): CounterStrategy | undefined {
  const s = game.sides[side];
  const faction = data.factions[s.faction];
  // Buildings say more about what is coming than the units alive just now.
  const weights: Record<string, number> = {};
  for (const b of s.plots) if (b?.kind === 'spawner') weights[faction.spawners[b.type].unit] = (weights[faction.spawners[b.type].unit] ?? 0) + 3;
  for (const u of game.units) if (u.side === side && !isCivilian(u) && u.type !== 'colossus') weights[u.type] = (weights[u.type] ?? 0) + 0.5;
  let total = 0;
  const share = { flying: 0, ranged: 0, melee: 0 };
  for (const [type, weight] of Object.entries(weights)) {
    const stats = baseStats(data, game, side, type);
    total += weight;
    if (stats.def.flying) share.flying += weight;
    else if (stats.range >= 40) share.ranged += weight;
    else share.melee += weight;
  }
  if (!total) return undefined;
  const towers = s.towers.filter(Boolean).length;
  const buildings = s.plots.filter((b) => b?.kind === 'spawner').length;
  const mines = s.mines.filter(Boolean).length;
  return counters.find(({ when }) =>
    (when.towers === undefined || towers >= when.towers) &&
    (when.flying === undefined || share.flying / total >= when.flying) &&
    (when.ranged === undefined || share.ranged / total >= when.ranged) &&
    (when.melee === undefined || share.melee / total >= when.melee) &&
    (when.rushBefore === undefined || (game.time < when.rushBefore && buildings >= 4 && mines <= 1)),
  );
}

export function adapter(base: StrategistParams) {
  let next = base.adapt ?? 0;
  let seen: string | undefined;
  let chosen: string | undefined;
  let current = base;
  /** Returns the settings to play with now, and whether they have just changed. */
  return (data: GameData, game: Game, enemy: Side): { params: StrategistParams; changed: boolean } => {
    let changed = false;
    if (base.adapt && base.counters && game.time >= next) {
      next = game.time + base.adapt;
      const found = recognise(data, game, enemy, base.counters);
      // Seen twice in a row before it counts, so that it does not flip back and forth.
      if (found?.name === seen && seen !== chosen) {
        chosen = seen;
        current = { ...base, ...found?.params };
        changed = true;
      }
      seen = found?.name;
    }
    return { params: current, changed };
  };
}
