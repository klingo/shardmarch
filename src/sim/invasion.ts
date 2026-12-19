import type { GameData } from '../data/types';
import { random } from './rng';
import { statsOfUnit } from './stats';
import { type Game, HORDE, isCivilian, type Owner, type Side, type Unit } from './types';

/**
 * The shard invasion. Monsters gather in the middle of the field and defend their nest.
 * Each side fills a claim bar by killing them with its units; the side that fills it first
 * takes command of them for a while, and on the last stage for good.
 */

/** Whether one owner may attack another. Monsters are everyone's foe until a side claims them. */
export function isFoe(game: Game, a: Owner, b: Owner): boolean {
  if (a === b) return false;
  const claimer = game.claim?.side;
  return !((a === HORDE && b === claimer) || (b === HORDE && a === claimer));
}

/**
 * The contest for the last, permanent claim: wild monsters no longer wait in their nest but march
 * on both keeps in ever stronger waves, so that the match comes to an end.
 */
export const finalContest = (data: GameData, game: Game) => !game.claim && game.claims >= data.invasion.durations.length - 1;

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
  if (side === undefined || game.claim?.side === side) return;
  const value = statsOfUnit(data, game, monster).def.value;
  game.claimPoints[side] = Math.min(claimGoal(data, game), game.claimPoints[side] + value);
}

/** A spot in the nest for a monster to guard. */
const nestSpot = (data: GameData, game: Game) => ({
  x: nestCentre(data).x + (random(game) - 0.5) * 80,
  y: 8 + random(game) * (data.rules.field.depth - 16),
});

/** When a claim ends, monsters with someone to fight stay; the others walk back to the nest. */
function release(data: GameData, game: Game) {
  for (const u of game.units) {
    if (u.side !== HORDE) continue;
    const stats = statsOfUnit(data, game, u);
    const sight = Math.max(data.rules.aggroRadius, stats.range + 10);
    u.stray = game.units.some(
      (e) => e.side !== HORDE && e.hp > 0 && !isCivilian(e) && Math.hypot(e.x - u.x, e.y - u.y) <= sight && (stats.def.canHitAir || !statsOfUnit(data, game, e).def.flying),
    );
    u.post = u.stray ? { x: u.x, y: u.y } : nestSpot(data, game);
    u.targetId = 0;
  }
  if (finalContest(data, game)) march(game.units.filter((u) => u.side === HORDE));
}

/** Splits monsters evenly between the two keeps. */
function march(monsters: Unit[]) {
  monsters.forEach((u, i) => {
    u.march = (i % 2) as Side;
    u.stray = false;
  });
}

function spawnWave(data: GameData, game: Game, extra: number, stronger = false) {
  const inv = data.invasion;
  game.wave++;
  if (stronger) game.level = game.level ? game.level + 1 : inv.startLevel;
  game.waveAt = game.time;
  const pattern = inv.waves[(game.wave - 1) % inv.waves.length];
  const count = Math.min(inv.count.max, Math.round(inv.count.base + inv.count.perWave * (game.wave - 1)));
  game.waveSize = count;
  const first = game.units.length;
  const centre = nestCentre(data);
  for (let i = 0; i < count; i++) {
    const type = pattern[i % pattern.length];
    const { x, y } = nestSpot(data, game);
    const unit: Unit = {
      id: game.nextId++, side: HORDE, type, wave: game.level + extra, post: { x, y },
      x, y, hp: 0, maxHp: 0, radius: inv.units[type].radius ?? 4,
      home: 0, level: 1, perks: [], promoted: false,
      cooldown: 0, healCooldown: 0, leapCooldown: 0, targetId: 0,
      slowUntil: 0, slowFactor: 0, burnUntil: 0, burnDps: 0, burnHome: 0,
      attackedAt: -99, struckAt: -99, moving: false, facing: i % 2 ? 1 : -1,
    };
    unit.hp = unit.maxHp = statsOfUnit(data, game, unit).hp;
    game.units.push(unit);
  }
  if (finalContest(data, game)) march(game.units.slice(first));
  // Reinforcements for a claim are not announced as a new level.
  if (stronger) game.events.push({ type: 'wave', side: HORDE, ...centre, wave: game.level });
}

/** Extra strength, in waves, of monsters fighting for a side on this stage. */
const boost = (data: GameData, stage: number) => data.invasion.boost * (stage - 1);

function claim(data: GameData, game: Game, side: Side) {
  const inv = data.invasion;
  game.claims++;
  // The winner starts over; the other side keeps its progress.
  game.claimPoints[side] = 0;
  const stage = Math.min(inv.durations.length, game.claims);
  const seconds = inv.durations[stage - 1];
  game.claim = { side, stage, until: seconds ? game.time + seconds : null };
  // The survivors grow as strong as the stage, and a fresh wave joins them.
  for (const u of game.units) {
    if (u.side !== HORDE) continue;
    u.stray = false;
    u.march = undefined;
    if (!boost(data, stage)) continue;
    const share = u.hp / u.maxHp;
    u.wave! += boost(data, stage);
    u.maxHp = statsOfUnit(data, game, u).hp;
    u.hp = u.maxHp * share;
  }
  spawnWave(data, game, boost(data, stage));
  game.events.push({ type: 'claim', side, stage, ...nestCentre(data) });
}

export function runInvasion(data: GameData, game: Game) {
  const inv = data.invasion;
  if (game.time < inv.start) return;
  if (game.wave === 0) return spawnWave(data, game, 0, true);

  if (game.claim?.until != null && game.time >= game.claim.until) {
    // The survivors turn wild again.
    game.events.push({ type: 'release', side: game.claim.side, ...nestCentre(data) });
    game.claim = null;
    release(data, game);
  }
  if (!game.claim) {
    const [a, b] = game.claimPoints;
    // Equal full bars wait for the next kill to decide.
    if (Math.max(a, b) >= claimGoal(data, game) && a !== b) return claim(data, game, a > b ? 0 : 1);
  }

  const alive = game.units.reduce((n, u) => n + (u.side === HORDE ? 1 : 0), 0);
  // A cleared field is refilled at once; otherwise waves keep their distance.
  if (alive > 0 && game.time - game.waveAt < inv.interval) return;
  // A claimed horde is reinforced until the claim ends; a wild one only once it has been thinned out,
  // except in the final contest, when the waves keep coming.
  if (game.claim) {
    if (alive < inv.count.max * 2) spawnWave(data, game, boost(data, game.claim.stage));
  } else if (finalContest(data, game)) {
    if (alive < inv.count.max * 2) spawnWave(data, game, 0, true);
  } else if (alive <= game.waveSize * inv.respawnBelow) spawnWave(data, game, 0, true);
}
