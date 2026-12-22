/**
 * How the computer fights for the rift. It has only the commands a player has: one stance for the whole
 * army, powers and purchases. Every rule has its own switch in `ai.json`.
 */
import type { GameData, StrategistParams } from '../data/types';
import { mercenaryPrice, quote } from '../sim/commands';
import { allegiance, atRift, holdOf, isFoe } from '../sim/invasion';
import { statsOfUnit } from '../sim/stats';
import { type Game, HORDE, isCivilian, type Side, type Stance } from '../sim/types';
import type { Issue } from './brain';
import { armyValue } from './evaluate';

export interface RiftMemory {
  /** The opening strike has been released. */
  struck: boolean;
  /** Gathered enough, and on the way. */
  marching: boolean;
}

export const riftMemory = (): RiftMemory => ({ struck: false, marching: false });

/** Shortly before the rift opens, gold and meter are held back for one strike. */
export const hoarding = (data: GameData, game: Game, params: StrategistParams) =>
  !!params.hoard && game.time >= data.invasion.start - params.hoard && game.time < data.invasion.start;

/** Mercenaries and reinforcements set out together as the rift opens. */
export function openingStrike(data: GameData, game: Game, side: Side, params: StrategistParams, memory: RiftMemory, issue: Issue) {
  if (!params.hoard || memory.struck || !game.rift) return;
  memory.struck = true;
  issue({ type: 'mercenaries' });
  const faction = data.factions[game.sides[side].faction];
  for (const [id, power] of Object.entries(faction.powers)) if (power.squad) issue({ type: 'power', power: id, x: 0, y: 0 });
  issue({ type: 'stance', stance: 'charge' });
}

/** Gold to leave untouched for the opening strike. */
export const strikeFund = (data: GameData, game: Game, side: Side, params: StrategistParams) =>
  hoarding(data, game, params) ? mercenaryPrice(data, game.sides[side]) : 0;

/** The stance the rift calls for, or null to leave the choice to the usual rules. */
export function riftStance(data: GameData, game: Game, side: Side, params: StrategistParams, memory: RiftMemory): Stance | null {
  if (!game.rift) return null;
  if (params.surgeRide) {
    let ours = 0;
    let theirs = 0;
    for (const u of game.units) {
      if (u.loyal === undefined || u.hp <= 0) continue;
      if (u.loyal === side) ours++;
      else theirs++;
    }
    // Walk in behind one's own monsters; meet the enemy's under one's own towers.
    if (theirs >= params.surgeRide) return 'hold';
    if (ours >= params.surgeRide) return 'advance';
  }
  if (params.muster) {
    const own = armyValue(data, game, side);
    const foe = armyValue(data, game, (1 - side) as Side);
    const size = game.units.filter((u) => u.side === side && !isCivilian(u)).length;
    if (own >= foe * params.muster || size >= data.rules.unitCap - 5) memory.marching = true;
    else if (own < foe * params.holdBelow) memory.marching = false;
    return memory.marching ? 'charge' : 'hold';
  }
  return null;
}

/** A few enemies are all that stops the meter: a damaging power is worth casting on them alone. */
export function clearBlockers(data: GameData, game: Game, side: Side, params: StrategistParams, issue: Issue) {
  if (!params.blockers || !game.rift || holdOf(data, game, side) < data.invasion.minHold) return;
  const enemy = (1 - side) as Side;
  const blockers = game.units.filter((u) => u.side !== HORDE && isFoe(side, allegiance(u)) && u.hp > 0 && !isCivilian(u) && u.type !== 'colossus' && atRift(data, enemy, u));
  if (!blockers.length || blockers.length > params.blockers) return;
  const s = game.sides[side];
  for (const [id, power] of Object.entries(data.factions[s.faction].powers)) {
    if (power.kind !== 'meteor') continue;
    // It has to kill them all, and it cannot hit flyers.
    const [first] = blockers;
    const reached = blockers.every((u) => u.hp <= power.amount && !statsOfUnit(data, game, u).def.flying && Math.hypot(u.x - first.x, u.y - first.y) <= power.radius * 0.8);
    const cast = { type: 'power', power: id, x: first.x, y: first.y } as const;
    if (reached && quote(data, game, side, cast).ok) issue(cast);
  }
}
