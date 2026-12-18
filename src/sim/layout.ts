import type { DepositId, GameData } from '../data/types';
import type { Side, StructureKind } from './types';

export const direction = (side: Side): 1 | -1 => (side === 0 ? 1 : -1);

/** Converts a left-side x coordinate into the given side's coordinate. */
export const sideX = (data: GameData, side: Side, x: number) => (side === 0 ? x : data.rules.field.width - x);

export function slotPosition(data: GameData, side: Side, kind: StructureKind, index: number): { x: number; y: number } {
  const f = data.rules.field;
  let x = f.keepX;
  let y = f.depth / 2;
  if (kind === 'spawner' || kind === 'lodge') {
    [x, y] = f.plots[index];
  } else if (kind === 'mine') {
    [x, y] = f.mines[index];
  } else if (kind === 'tower') {
    x = f.towerX;
    y = f.towerY[index];
  }
  return { x: sideX(data, side, x), y };
}

export function depositPosition(data: GameData, side: Side, deposit: DepositId) {
  const f = data.rules.field;
  const x = deposit === 'rich' ? f.richCrystalX : sideX(data, side, deposit === 'home' ? f.homeCrystalX : f.width - f.homeCrystalX);
  return { x, y: f.depth / 2 };
}
