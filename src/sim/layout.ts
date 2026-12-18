import type { GameData } from '../data/types';
import type { Side, StructureKind } from './types';

export const direction = (side: Side): 1 | -1 => (side === 0 ? 1 : -1);

/** Converts a left-side x coordinate into the given side's coordinate. */
export const sideX = (data: GameData, side: Side, x: number) => (side === 0 ? x : data.rules.field.width - x);

export const PLOT_COUNT = 10;
export const MINE_COUNT = 4;
export const TOWER_COUNT = 4;

export function slotPosition(data: GameData, side: Side, kind: StructureKind, index: number): { x: number; y: number } {
  const f = data.rules.field;
  let x = f.keepX;
  let y = f.depth / 2;
  if (kind === 'spawner' || kind === 'lodge') {
    x = f.plotX[index % f.plotX.length];
    y = f.plotY[Math.floor(index / f.plotX.length)];
  } else if (kind === 'mine') {
    x = f.mineX[index % f.mineX.length];
    y = f.mineY[Math.floor(index / f.mineX.length)];
  } else if (kind === 'tower') {
    x = f.towerX;
    y = f.towerY[index];
  }
  return { x: sideX(data, side, x), y };
}

export function depositPosition(data: GameData, side: Side, deposit: 'home' | 'rich') {
  const f = data.rules.field;
  const x = deposit === 'home' ? sideX(data, side, f.homeCrystalX) : f.richCrystalX;
  return { x, y: f.depth / 2 };
}
