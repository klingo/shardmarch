import type { GameData } from '../data/types';
import { applyCommand } from '../sim/commands';
import { step } from '../sim/step';
import type { Game, Side } from '../sim/types';
import type { Brain } from './brain';
import { easyBrain } from './easy';
import { type Script, scriptedBrain } from './scripted';
import { strategistBrain } from './strategist';

export type Difficulty = 'easy' | 'normal' | 'hard';
/** `log:<file>` is only understood by the simulator, which can read files. */
export type PlayerKind = Difficulty | Script | 'idle' | `log:${string}`;

export function createBrain(data: GameData, kind: PlayerKind, seed: number): Brain {
  if (kind === 'easy') return easyBrain(data, seed);
  if (kind === 'normal' || kind === 'hard') return strategistBrain(data.ai[kind], seed);
  if (kind === 'idle') return { interval: 60, think() {} };
  return scriptedBrain(kind as Script);
}

/** Plays a whole match between two computer players. */
export function runMatch(data: GameData, game: Game, brains: [Brain, Brain], onTick?: (game: Game) => void): Game {
  const next = [0.5, 0.5];
  while (game.winner === null) {
    // Who decides first alternates, so neither side has a standing advantage.
    const first = game.tick % 2;
    for (const side of [first, 1 - first] as Side[]) {
      if (game.time < next[side]) continue;
      next[side] = game.time + brains[side].interval;
      brains[side].think(data, game, side, (c) => applyCommand(data, game, side, c));
    }
    step(data, game);
    onTick?.(game);
  }
  return game;
}
