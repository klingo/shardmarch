/**
 * A match can be rebuilt exactly from its seed and the commands given, since the simulation is
 * deterministic. That makes a few kilobytes enough to watch a match again.
 */
import type { GameData } from './data/types';
import { applyCommand, type Command } from './sim/commands';
import { createGame } from './sim/create';
import { step } from './sim/step';
import type { Game, Side } from './sim/types';

export interface MatchLog {
  build: string;
  difficulty: string;
  seed: number;
  faction: string;
  /** The opponent's faction, when it differs. */
  foe?: string;
  invasionStart: number;
  hardEnd: number;
  /** How many steps the match ran. */
  ticks: number;
  /** [step, side, command], in the order they were given. */
  commands: [number, Side, Command][];
}

/** Applies a command and notes it down if it took effect. */
export function record(log: MatchLog, data: GameData, game: Game, side: Side, command: Command): boolean {
  const done = applyCommand(data, game, side, command);
  if (done) log.commands.push([game.tick, side, command]);
  return done;
}

/** The data must carry the log's invasion start and time limit. */
export function replay(data: GameData, log: MatchLog, onTick?: (game: Game) => void): Game {
  const game = createGame(data, { seed: log.seed, factions: [log.faction, log.foe ?? log.faction], difficulty: log.difficulty });
  let next = 0;
  while (game.tick < log.ticks && game.winner === null) {
    while (next < log.commands.length && log.commands[next][0] === game.tick) {
      const [, side, command] = log.commands[next++];
      applyCommand(data, game, side, command);
    }
    step(data, game);
    onTick?.(game);
  }
  return game;
}
