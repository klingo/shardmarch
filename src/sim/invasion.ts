import type { GameData } from '../data/types';
import { random } from './rng';
import { statsOfUnit } from './stats';
import { type Game, HORDE, type Owner, type Side, type Unit } from './types';

/**
 * The shard invasion. Wild monsters gather in the middle of the field and defend their nest.
 * Each side fills a claim bar by killing them with its units; the side that fills it first wins
 * a horde that fights for it until it falls. After a pause new wild monsters appear.
 * In the end the rift breaks open: no more claims, and ever stronger waves march until a keep falls.
 */

/** Whom a unit fights for: its side, unless it is a monster that has been claimed. */
export const allegiance = (u: { side: Owner; loyal?: Side }): Owner => u.loyal ?? u.side;

/** Whether two allegiances may attack each other. */
export const isFoe = (a: Owner, b: Owner) => a !== b;

/** Wild monsters leave the nest for the keeps when nobody has claimed them in time. */
export const marching = (data: GameData, game: Game) => game.overrun || (!game.claim && game.time >= game.contestAt + data.invasion.marchAfter);

/** While the invasion lasts, only the side commanding the monsters may work the far crystals. */
export const farCrystalsLocked = (game: Game, side: Side) => game.wave > 0 && game.claim?.side !== side;

export const nestCentre = (data: GameData) => ({ x: data.rules.field.width / 2, y: data.rules.field.depth / 2 });

/** Claim points come only from monsters killed by units, never by towers, the keep or powers. */
export const killClaim = (data: GameData, game: Game, side: Owner, type: string): Side | undefined =>
  side !== HORDE && Object.values(data.factions[game.sides[side].faction].spawners).some((s) => s.unit === type) ? side : undefined;

/** Points needed for the next claim; every claim makes the one after it dearer. */
export const claimGoal = (data: GameData, game: Game) => Math.round(data.invasion.goal * data.invasion.goalGrowth ** game.claims);

export function addClaimPoints(data: GameData, game: Game, monster: Unit) {
  const side = monster.claimBy;
  // Claimed monsters are worth nothing toward a claim.
  if (side === undefined || monster.loyal !== undefined || game.overrun) return;
  const value = statsOfUnit(data, game, monster).def.value;
  game.claimPoints[side] = Math.min(claimGoal(data, game), game.claimPoints[side] + value);
}

/** A spot in the nest for a monster to guard. */
const nestSpot = (data: GameData, game: Game) => ({
  x: nestCentre(data).x + (random(game) - 0.5) * 80,
  y: 8 + random(game) * (data.rules.field.depth - 16),
});

function spawn(data: GameData, game: Game, count: number, strength: number, loyal?: Side) {
  const inv = data.invasion;
  game.wave++;
  const pattern = inv.waves[(game.wave - 1) % inv.waves.length];
  for (let i = 0; i < count; i++) {
    const type = pattern[i % pattern.length];
    const { x, y } = nestSpot(data, game);
    const unit: Unit = {
      id: game.nextId++, side: HORDE, type, wave: strength, loyal, post: { x, y },
      x, y, hp: 0, maxHp: 0, radius: inv.units[type].radius ?? 4,
      home: 0, level: 1, perks: [], promoted: false,
      cooldown: 0, healCooldown: 0, leapCooldown: 0, targetId: 0,
      slowUntil: 0, slowFactor: 0, burnUntil: 0, burnDps: 0, burnHome: 0,
      attackedAt: -99, struckAt: -99, moving: false, facing: i % 2 ? 1 : -1,
    };
    unit.hp = unit.maxHp = statsOfUnit(data, game, unit).hp;
    game.units.push(unit);
  }
}

/** A new wild wave, one level stronger than the last. */
function wildWave(data: GameData, game: Game) {
  const inv = data.invasion;
  game.level = game.level ? game.level + 1 : inv.startLevel;
  const count = Math.min(inv.count.max, Math.round(inv.count.base + inv.count.perWave * (game.level - inv.startLevel)));
  spawn(data, game, count, game.level);
  game.events.push({ type: 'wave', side: HORDE, ...nestCentre(data), wave: game.level });
}

/** An overrun wave: stronger than the last, whether or not that one has been beaten. */
function overrunWave(data: GameData, game: Game) {
  const { overrun, count } = data.invasion;
  game.waveAt = game.time;
  game.level += overrun.levels;
  const wild = game.units.filter((u) => u.side === HORDE && u.loyal === undefined).length;
  spawn(data, game, Math.max(0, Math.min(count.max, overrun.max - wild)), game.level);
  game.events.push({ type: 'wave', side: HORDE, ...nestCentre(data), wave: game.level });
}

/** The winner takes the survivors and a large horde besides. */
function claim(data: GameData, game: Game, side: Side) {
  const inv = data.invasion;
  game.claims++;
  // The winner starts over; the other side keeps its progress.
  game.claimPoints[side] = 0;
  game.claim = { side, stage: game.claims, until: game.time + inv.rest };
  const boost = inv.boost * Math.min(game.claims - 1, 2);
  for (const u of game.units) {
    if (u.side !== HORDE || u.loyal !== undefined) continue;
    const share = u.hp / u.maxHp;
    u.loyal = side;
    u.march = undefined;
    u.targetId = 0;
    u.wave! += boost;
    u.maxHp = statsOfUnit(data, game, u).hp;
    u.hp = u.maxHp * share;
  }
  const army = Math.min(inv.army.max, inv.army.base + inv.army.perClaim * (game.claims - 1));
  spawn(data, game, army, game.level + boost, side);
  game.events.push({ type: 'claim', side, stage: game.claims, ...nestCentre(data) });
}

export function runInvasion(data: GameData, game: Game) {
  if (game.time < data.invasion.start) return;
  if (game.wave === 0) {
    game.contestAt = game.time;
    return wildWave(data, game);
  }

  const { overrun } = data.invasion;
  if (!game.overrun && game.time >= data.invasion.start + overrun.after) {
    game.overrun = true;
    game.claim = null;
    game.claimPoints = [0, 0];
    game.events.push({ type: 'overrun', side: HORDE, ...nestCentre(data) });
    overrunWave(data, game);
  }

  if (game.overrun) {
    if (game.time >= game.waveAt + overrun.every) overrunWave(data, game);
  } else if (game.claim) {
    if (game.time < game.claim.until) return;
    game.claim = null;
    game.contestAt = game.time;
    wildWave(data, game);
  } else {
    const [a, b] = game.claimPoints;
    // Equal full bars wait for the next kill to decide.
    if (Math.max(a, b) >= claimGoal(data, game) && a !== b) {
      claim(data, game, a > b ? 0 : 1);
      game.marching = false;
      return;
    }
    // Wild monsters only grow once the last of them has been beaten.
    if (!game.units.some((u) => u.side === HORDE && u.loyal === undefined)) wildWave(data, game);
  }
  sendOff(data, game);
}

/** Sends the wild monsters to both keeps, split evenly, once their time is up. */
function sendOff(data: GameData, game: Game) {
  const now = marching(data, game);
  if (now && !game.marching) game.events.push({ type: 'march', side: HORDE, ...nestCentre(data) });
  game.marching = now;
  if (!now) return;
  for (const u of game.units) {
    if (u.side !== HORDE || u.loyal !== undefined || u.march !== undefined) continue;
    u.march = (u.id % 2) as Side;
  }
}
