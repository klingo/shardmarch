import type { GameData, StrategistParams } from '../data/types';
import { type Command, quote } from '../sim/commands';
import { armyProfile } from './evaluate';
import type { Brain } from './brain';
import { crystalUnsafe } from '../sim/danger';
import { aimTowers, choosePerks, chooseStance, usePowers } from './strategist';

/** A purchase and the earliest second it may be made. */
export type PlanStep = [time: number, command: Command];

/** The purchases of one side of a recorded match, in order. */
export const planFrom = (commands: [tick: number, side: number, command: Command][], side: number, tickRate: number): PlanStep[] =>
  commands
    .filter(([, by, c]) => by === side && ['build', 'mine', 'tower', 'upgrade', 'research', 'mercenaries'].includes(c.type))
    .map(([tick, , c]) => [tick / tickRate, c]);

/**
 * Plays somebody's build order: each purchase in turn, as soon as it can be paid and no earlier
 * than it was first made. Perks, powers and aiming are decided as the computer would. It stands
 * in for a person when tuning the computer opponent.
 */
export function planBrain(params: StrategistParams, plan: PlanStep[]): Brain {
  const waiting = [...plan];
  return {
    interval: params.interval,
    think(data: GameData, game, side, issue) {
      choosePerks(data, game, side, armyProfile(data, game, (1 - side) as 0 | 1), issue);
      // Saving up for gold holds everything back; missing crystals only hold back that purchase.
      for (let i = 0; i < waiting.length && waiting[i][0] <= game.time; ) {
        const check = quote(data, game, side, waiting[i][1]);
        if (check.reason === 'Not enough gold') break;
        if (check.reason === 'Not enough crystals') i++;
        else {
          // What can no longer be done, such as upgrading a fallen building, is left out.
          if (check.ok) issue(waiting[i][1]);
          waiting.splice(i, 1);
        }
      }
      // Cut off from its crystals, a player buys the Keep Crystal.
      if (game.sides[side].plots.some((b) => b?.kind === 'lodge') && crystalUnsafe(data, game, side, 'home')) {
        issue({ type: 'upgrade', group: 'keep', index: 0, upgrade: 'crystal' });
      }
      usePowers(data, game, side, issue, params);
      aimTowers(data, game, side, issue);
      chooseStance(data, game, side, issue, params.holdBelow, 1.25);
    },
  };
}
