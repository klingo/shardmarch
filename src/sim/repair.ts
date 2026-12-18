import type { GameData } from '../data/types';
import { sideX } from './layout';
import type { Game, Side, Structure, Unit } from './types';

/** Buildings hit this recently are too dangerous to work on. */
const QUIET = 4;
/** How long a repairman who was hit, or lost his job to an attack, stays in safety. */
const FLIGHT = 4;

/** The keep first, then the buildings from the keep outwards, the towers last. */
function order(data: GameData, game: Game, side: Side): Structure[] {
  const s = game.sides[side];
  const door = sideX(data, side, data.rules.field.keepX);
  const outwards = (list: (Structure | null)[]) =>
    list.filter((b): b is Structure => b !== null).sort((a, b) => Math.abs(a.x - door) - Math.abs(b.x - door) || a.id - b.id);
  return [s.keep, ...outwards(s.plots), ...outwards(s.towers)];
}

/** Behind the keep, where nothing can reach him. */
export const refuge = (data: GameData, side: Side) => ({ x: sideX(data, side, data.rules.field.keepX - 30), y: data.rules.field.depth / 2 });

/**
 * Where the repairman should be, and what he mends on arrival. He drops everything and runs
 * for the keep when he is hit or the building he is working on comes under attack.
 */
export function repairJob(data: GameData, game: Game, u: Unit): { x: number; y: number; job?: Structure } {
  const side = u.side as Side;
  const mend = u.mend!;
  const structures = order(data, game, side);
  const atWork = mend.working && structures.some((b) => Math.hypot(b.x - u.x, b.y - u.y) < 20 && game.time - b.attackedAt < 0.5);
  if (atWork || game.time - u.struckAt < 0.5) mend.fleeUntil = game.time + FLIGHT;
  if (game.time < mend.fleeUntil) return refuge(data, side);
  const job = structures.find((b) => b.hp > 0 && b.hp < b.maxHp && game.time - b.attackedAt >= QUIET);
  // He works from just below the building.
  return job ? { x: job.x, y: Math.min(data.rules.field.depth, job.y + 8), job } : refuge(data, side);
}
