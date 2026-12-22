import type { GameData } from '../data/types';
import { direction } from './layout';
import { random } from './rng';
import { statsOfUnit } from './stats';
import { type Game, HORDE, isCivilian, type Owner, type Side, type Unit } from './types';

/**
 * The shard invasion. A rift opens in the middle of the field and both sides fight to hold it.
 * A side that has army at the rift or beyond it, and the enemy none, pushes a tug-of-war meter its way; a full meter
 * releases a surge of monsters that fight for it until they fall, and the meter waits until they have.
 * After a while without a surge or an eruption, wild ones erupt and march on both keeps. Surges make the monsters
 * stronger; eruptions repeat the current level with more of them. In Overrun, some minutes after the rift opens,
 * every eruption is a level stronger and nothing holds them back, so that the match ends.
 */

/** Whom a unit fights for: its side, unless it is a monster of a surge. */
export const allegiance = (u: { side: Owner; loyal?: Side }): Owner => u.loyal ?? u.side;

/** Whether two allegiances may attack each other. */
export const isFoe = (a: Owner, b: Owner) => a !== b;

/** While the rift is open, only the side of the latest surge may work the far crystals. */
export const farCrystalsLocked = (game: Game, side: Side) => game.rift !== null && game.rift.owner !== side;

export const riftCentre = (data: GameData) => ({ x: data.rules.field.width / 2, y: data.rules.field.depth / 2 });

/** Whether this unit of a side stands at the rift or beyond it. */
export const atRift = (data: GameData, side: Side, u: { x: number }) =>
  (u.x - data.rules.field.width / 2) * direction(side) >= -data.invasion.radius;

/** The unit value a side holds the rift with. Monsters and the Colossus do not count. */
export const holdOf = (data: GameData, game: Game, side: Side) =>
  game.units.reduce(
    (n, u) => (u.side === side && u.hp > 0 && !isCivilian(u) && u.type !== 'colossus' && atRift(data, side, u) ? n + statsOfUnit(data, game, u).def.value : n),
    0,
  );

/** Whether any monster of a surge is still standing. */
export const surgeAlive = (game: Game) => game.units.some((u) => u.loyal !== undefined && u.hp > 0);

/** Level of the first wave: higher after a late start, when armies are already large. */
export const firstLevel = ({ invasion }: GameData) =>
  invasion.startLevel + Math.max(0, Math.floor((invasion.start - invasion.late.after) / invasion.late.every));

/** When every eruption starts to come a level stronger. */
export const overrunAt = ({ invasion }: GameData) => invasion.start + invasion.overrunAfter;

/** The next wave, larger than the last: loyal to a side, or wild and split between both keeps. */
function spawn(data: GameData, game: Game, loyal?: Side) {
  const inv = data.invasion;
  const [a, b] = game.rift!.surges;
  const stronger = loyal === undefined ? game.time >= overrunAt(data) : (a + b) % inv.surgesPerLevel === 0;
  game.level = !game.level ? firstLevel(data) : game.level + (stronger ? 1 : 0);
  game.wave++;
  game.rift!.quietSince = game.time;
  const count = Math.min(inv.count.max, Math.round(inv.count.base + inv.count.perWave * (game.wave - 1)));
  const pattern = inv.waves[(game.wave - 1) % inv.waves.length];
  const centre = riftCentre(data);
  let x = 0;
  let y = 0;
  for (let i = 0; i < count; i++) {
    // Wild monsters come in mirrored pairs, so that both keeps face exactly the same.
    const mirrored = loyal === undefined && i % 2 === 1;
    const type = pattern[(loyal === undefined ? i >> 1 : i) % pattern.length];
    if (!mirrored) {
      x = centre.x + (random(game) - 0.5) * 80;
      y = 8 + random(game) * (data.rules.field.depth - 16);
    }
    const unit: Unit = {
      id: game.nextId++, side: HORDE, type, wave: game.level, loyal,
      x: mirrored ? centre.x * 2 - x : x, y,
      hp: 0, maxHp: 0, radius: inv.units[type].radius ?? 4,
      home: 0, level: 1, perks: [], promoted: false,
      cooldown: 0, healCooldown: 0, leapCooldown: 0, targetId: 0,
      slowUntil: 0, slowFactor: 0, burnUntil: 0, burnDps: 0, burnHome: 0,
      attackedAt: -99, struckAt: -99, moving: false, facing: i % 2 ? 1 : -1,
    };
    if (loyal === undefined) unit.march = (i % 2) as Side;
    unit.hp = unit.maxHp = statsOfUnit(data, game, unit).hp;
    game.units.push(unit);
  }
}

export function runInvasion(data: GameData, game: Game, dt: number) {
  const inv = data.invasion;
  if (game.time < inv.start) return;
  if (!game.rift) {
    game.rift = { meter: 0, hold: [0, 0], surges: [0, 0], owner: null, quietSince: game.time };
    game.events.push({ type: 'rift', side: HORDE, ...riftCentre(data) });
  }
  const rift = game.rift;
  const overrun = game.time >= overrunAt(data);
  if (overrun && !rift.overrun) {
    rift.overrun = true;
    game.events.push({ type: 'overrun', side: HORDE, ...riftCentre(data) });
  }
  // While a surge's monsters are alive the rift is shut: no hold, no charge, and before Overrun no eruption.
  const shut = surgeAlive(game);
  const a = shut ? 0 : holdOf(data, game, 0);
  const b = shut ? 0 : holdOf(data, game, 1);
  rift.hold = [a, b];
  if (shut) {
    rift.meter = 0;
    if (!overrun) rift.quietSince = game.time;
  }
  // Only a side with the rift to itself charges the meter: one unit of the other side stops it.
  if ((a === 0) !== (b === 0) && a + b >= inv.minHold) {
    const pushing: Side = a > 0 ? 0 : 1;
    rift.meter += ((pushing === 0 ? 1 : -1) * dt) / (inv.charge * inv.chargeGrowth ** rift.surges[pushing]);
  }
  if (Math.abs(rift.meter) >= 1) {
    const side: Side = rift.meter > 0 ? 0 : 1;
    rift.meter = 0;
    rift.surges[side]++;
    rift.owner = side;
    spawn(data, game, side);
    game.events.push({ type: 'surge', side, level: game.level, ...riftCentre(data) });
  } else if (game.time - rift.quietSince >= inv.eruptAfter) {
    spawn(data, game);
    game.events.push({ type: 'eruption', side: HORDE, level: game.level, ...riftCentre(data) });
  }
}
