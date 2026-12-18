import type { GameData } from '../data/types';
import type { Command } from '../sim/commands';
import type { Game, Side } from '../sim/types';

export type Issue = (command: Command) => boolean;

export interface Brain {
  /** Seconds between decisions. */
  interval: number;
  think(data: GameData, game: Game, side: Side, issue: Issue): void;
}

export const freeSlot = (list: unknown[]) => list.indexOf(null);
export const count = (list: unknown[]) => list.filter(Boolean).length;
