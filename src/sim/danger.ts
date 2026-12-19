import type { DepositId, GameData } from '../data/types';
import { allegiance, isFoe } from './invasion';
import { depositPosition, direction } from './layout';
import { type Game, isCivilian, type Side } from './types';

/**
 * Whether an enemy fighter stands at a crystal or anywhere between it and its owner's side,
 * so that gatherers would walk into it. The crystal behind the keep is always safe.
 */
export function crystalUnsafe(data: GameData, game: Game, side: Side, id: DepositId): boolean {
  if (id === 'keep') return false;
  const dir = direction(side);
  const limit = depositPosition(data, side, id).x * dir + data.rules.gatherer.danger;
  return game.units.some((u) => u.hp > 0 && !isCivilian(u) && isFoe(side, allegiance(u)) && u.x * dir < limit);
}
