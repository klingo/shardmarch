import type { GameData } from '../data/types';
import { sideX } from './layout';
import type { Game, Side, Structure } from './types';

const SPEED = 35;
/** Buildings hit this recently are too dangerous to work on. */
const QUIET = 4;

/** The keep first, then the buildings from the keep outwards, the towers last. */
function order(data: GameData, game: Game, side: Side): Structure[] {
  const s = game.sides[side];
  const door = sideX(data, side, data.rules.field.keepX);
  const outwards = (list: (Structure | null)[]) =>
    list.filter((b): b is Structure => b !== null).sort((a, b) => Math.abs(a.x - door) - Math.abs(b.x - door) || a.id - b.id);
  return [s.keep, ...outwards(s.plots), ...outwards(s.towers)];
}

/** The keep's repairman walks to the first damaged building and mends it. Nothing can hurt him. */
export function runRepair(data: GameData, game: Game, dt: number) {
  for (const side of [0, 1] as const) {
    const s = game.sides[side];
    const level = s.keep.upgrades.repair ?? 0;
    if (!level) continue;
    const rate = level * data.factions[s.faction].keep.upgrades.repair.value;
    const r = (s.repairman ??= { x: s.keep.x, y: s.keep.y, facing: 1, moving: false, working: false });
    const job = order(data, game, side).find((b) => b.hp > 0 && b.hp < b.maxHp && game.time - b.attackedAt >= QUIET);
    const goal = job ?? s.keep;
    // He works from just below the building.
    const dx = goal.x - r.x;
    const dy = Math.min(data.rules.field.depth, goal.y + 8) - r.y;
    const d = Math.hypot(dx, dy);
    const step = SPEED * dt;
    r.moving = d > step;
    r.working = !r.moving && job !== undefined;
    if (Math.abs(dx) > 0.5) r.facing = dx > 0 ? 1 : -1;
    if (r.moving) {
      r.x += (dx / d) * step;
      r.y += (dy / d) * step;
      continue;
    }
    r.x += dx;
    r.y += dy;
    if (job) job.hp = Math.min(job.maxHp, job.hp + rate * dt);
  }
}
