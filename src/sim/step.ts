import type { DepositId, GameData } from '../data/types';
import { refreshTrained } from './commands';
import { addClaimPoints, farCrystalsLocked, isFoe, killClaim, nestCentre, runInvasion } from './invasion';
import { crystalUnsafe } from './danger';
import { depositPosition, direction, sideX } from './layout';
import { refuge, repairJob } from './repair';
import { random } from './rng';
import { defenseStats, statsOfUnit, structureMaxHp, unitStats, type UnitStats } from './stats';
import { type Focus, type Game, type Hit, HORDE, type Owner, type Side, type Structure, type Unit, type Zone, isCivilian, type SideState } from './types';

export const STRUCTURE_RADIUS = { keep: 24, tower: 8, spawner: 17, lodge: 17, mine: 14 } as const;
const UNIT_RADIUS = 4;

const other = (side: Side): Side => (side === 0 ? 1 : 0);

interface Frame {
  data: GameData;
  game: Game;
  dt: number;
  /** Living units by owner; the third list holds the monsters. */
  units: [Unit[], Unit[], Unit[]];
  /** Structures that can be attacked, per owning side. Gold mines are never included. */
  structures: [Structure[], Structure[]];
  unitById: Map<number, Unit>;
  structureById: Map<number, Structure>;
  hits: Hit[];
  /** Spawner that dealt the latest damage to each unit this tick, for kill experience. */
  lastHit: Map<number, number>;
  lastHitBy: Map<number, Owner>;
  /** Units a power has struck this tick; their loss does not fill the meter. */
  struckByPower: Set<number>;
}

/** Everything a unit or tower of this owner may attack. */
const foes = (frame: Frame, owner: Owner): Unit[] =>
  ([0, 1, HORDE] as const).flatMap((other) => (isFoe(frame.game, owner, other) ? frame.units[other] : []));

const foeStructures = (frame: Frame, owner: Owner): Structure[] => {
  if (owner !== HORDE) return frame.structures[other(owner)];
  const claimer = frame.game.claim?.side;
  return claimer === undefined ? [...frame.structures[0], ...frame.structures[1]] : frame.structures[other(claimer)];
};

export function step(data: GameData, game: Game, dt = 1 / data.rules.tickRate): void {
  if (game.winner !== null) return;
  game.events = [];
  game.tick++;
  game.time += dt;

  const frame = createFrame(data, game, dt);
  const keepBefore = game.sides.map((s) => s.keep.hp / s.keep.maxHp);

  runEconomy(frame);
  runInvasion(data, game);
  // Monsters that have just arrived take part at once.
  for (const u of game.units) if (!frame.unitById.has(u.id)) addUnit(frame, u, false);
  runBuildings(frame);
  runZones(frame);
  for (const u of game.units) {
    if (u.gather) runGatherer(frame, u);
    else if (u.mend) runRepairer(frame, u);
    else if (u.type === 'colossus') runColossus(frame, u);
    else if (u.side === HORDE && !game.claim) runNest(frame, u);
    else runUnit(frame, u);
  }
  runDefenses(frame);
  runProjectiles(frame);
  for (const hit of frame.hits) resolveHit(frame, hit);
  separate(frame);
  removeDead(frame);
  runVeterancy(frame);
  checkWinner(frame, keepBefore);
}

function createFrame(data: GameData, game: Game, dt: number): Frame {
  const units: [Unit[], Unit[], Unit[]] = [[], [], []];
  const unitById = new Map<number, Unit>();
  for (const u of game.units) {
    units[u.side].push(u);
    unitById.set(u.id, u);
  }
  const structureById = new Map<number, Structure>();
  const structures = game.sides.map((s) => {
    const list = [s.keep, ...s.towers, ...s.plots].filter((x): x is Structure => x !== null);
    for (const x of list) structureById.set(x.id, x);
    return list;
  }) as [Structure[], Structure[]];
  return { data, game, dt, units, structures, unitById, structureById, hits: [], lastHit: new Map(), lastHitBy: new Map(), struckByPower: new Set() };
}

function runEconomy({ data, game, dt }: Frame) {
  for (const s of game.sides) {
    const mine = data.factions[s.faction].goldMine;
    let income = data.rules.keepIncome;
    for (const m of s.mines) if (m) income += mine.income + (m.upgrades.income ?? 0) * mine.upgrades.income.value;
    s.gold += income * dt;
    s.stats.goldEarned += income * dt;
  }
}

function addUnit(frame: Frame, unit: Unit, isNew = true) {
  if (isNew) frame.game.units.push(unit);
  frame.units[unit.side].push(unit);
  frame.unitById.set(unit.id, unit);
}

function newUnit(frame: Frame, home: Structure, type: string, promoted: boolean): Unit {
  const { data, game } = frame;
  const side = game.sides[home.side];
  const def = data.factions[side.faction].units[type];
  const key = { type, level: home.level, perks: [...home.perks], promoted, research: { ...home.research } };
  const hp = unitStats(data, side, key).hp;
  return {
    ...key,
    id: game.nextId++,
    side: home.side,
    x: home.x + direction(home.side) * 6,
    y: Math.max(2, Math.min(data.rules.field.depth - 2, home.y + (random(game) - 0.5) * 24)),
    hp, maxHp: hp,
    radius: def.radius ?? UNIT_RADIUS,
    home: home.id,
    cooldown: 0, healCooldown: 0, leapCooldown: 0, targetId: 0,
    slowUntil: 0, slowFactor: 0, burnUntil: 0, burnDps: 0, burnHome: 0,
    attackedAt: -99, struckAt: -99, moving: false,
    facing: direction(home.side),
  };
}

export const armySize = (game: Game, side: Side) => game.units.reduce((n, u) => n + (u.side === side && !isCivilian(u) ? 1 : 0), 0);

function runBuildings(frame: Frame) {
  const { data, game, dt } = frame;
  for (const s of game.sides) {
    const faction = data.factions[s.faction];
    callRepairman(frame, s);
    wakeColossus(frame, s);
    for (const b of s.plots) {
      if (!b) continue;
      if (b.kind === 'spawner') {
        if ((s.stalledUntil ?? 0) > game.time) continue;
        const def = faction.spawners[b.type];
        const up = (id: string) => (b.upgrades[id] ?? 0) * faction.spawnerUpgrades[id].value;
        b.timer += dt * (1 + up('spawnSpeed'));
        if (b.timer < def.spawnInterval) continue;
        let room = data.rules.unitCap - frame.units[b.side].filter((u) => !isCivilian(u)).length;
        if (room <= 0) {
          b.timer = def.spawnInterval;
          continue;
        }
        b.timer -= def.spawnInterval;
        // Some units have a limit of their own; their building waits, ready, while it is reached.
        const limit = faction.units[def.unit].limit;
        if (limit) {
          room = Math.min(room, limit - frame.units[b.side].filter((u) => u.type === def.unit).length);
          if (room <= 0) {
            b.timer = def.spawnInterval;
            continue;
          }
        }
        const count = Math.min(room, random(game) < up('twin') ? 2 : 1);
        for (let i = 0; i < count; i++, room--) {
          const unit = newUnit(frame, b, def.unit, random(game) < up('promote'));
          addUnit(frame, unit);
          s.stats.spawned++;
          s.stats.unitSpawned[def.unit] = (s.stats.unitSpawned[def.unit] ?? 0) + 1;
          game.events.push({ type: 'spawn', side: b.side, x: unit.x, y: unit.y, promoted: unit.promoted });
        }
      } else {
        const lodge = faction.lodge;
        // The Keep Crystal brings one extra gatherer, who joins the first lodge.
        const extra = s.keep.upgrades.crystal && s.plots.find((p) => p?.kind === 'lodge') === b ? 1 : 0;
        const wanted = lodge.gatherers + (b.upgrades.count ?? 0) * lodge.upgrades.count.value + extra;
        const have = frame.units[b.side].filter((u) => u.home === b.id).length;
        if (have >= wanted) continue;
        b.timer += dt * (1 + (b.upgrades.respawn ?? 0) * lodge.upgrades.respawn.value);
        // The first crew of a new lodge arrives together.
        if (b.timer < data.rules.gatherer.respawn) continue;
        b.timer = 0;
        const n = have === 0 ? wanted : 1;
        for (let i = 0; i < n; i++) {
          const unit = newUnit(frame, b, lodge.unit, false);
          unit.gather = { phase: 'out', timer: i * 0.8, carry: 0, deposit: 'home' };
          assign(frame, unit);
          addUnit(frame, unit);
        }
      }
    }
  }
}

/** A keep with the upgrade has one repairman, and sends a new one some time after losing him. */
function callRepairman(frame: Frame, s: SideState) {
  const { data, dt } = frame;
  const keep = s.keep;
  if (!keep.upgrades.repair) return;
  if (frame.units[keep.side].some((u) => u.mend)) keep.timer = data.rules.repairmanRespawn;
  else if ((keep.timer -= dt) <= 0) {
    const unit = newUnit(frame, keep, 'repairman', false);
    Object.assign(unit, refuge(data, keep.side), { mend: { working: false, fleeUntil: 0 } });
    addUnit(frame, unit);
  }
}

/** The Colossus wakes once: when its side is first broken into, or at once if bought after that. */
function wakeColossus(frame: Frame, s: SideState) {
  const { data, game } = frame;
  const keep = s.keep;
  if (s.colossusWoken || !keep.upgrades.colossus) return;
  if (!s.breached && keep.hp >= keep.maxHp * data.rules.colossus.keepBelow) return;
  s.colossusWoken = true;
  const unit = newUnit(frame, keep, 'colossus', false);
  unit.x = sideX(data, keep.side, data.rules.field.keepX + 40);
  unit.y = data.rules.field.depth / 2;
  unit.bornAt = game.time;
  // It needs a moment to rise before it can swing.
  unit.cooldown = 1.2;
  addUnit(frame, unit);
  // Waking, it shakes apart whatever enemy fighters stand on its half.
  const { shockwave, stall } = data.rules.colossus;
  for (const e of foes(frame, keep.side)) {
    if (e.hp <= 0 || isCivilian(e) || (e.x - data.rules.field.width / 2) * direction(keep.side) > 0) continue;
    frame.struckByPower.add(e.id);
    frame.lastHitBy.set(e.id, keep.side);
    e.claimBy = undefined;
    e.hp -= shockwave;
    e.struckAt = game.time;
  }
  if (stall) game.sides[other(keep.side)].stalledUntil = game.time + stall;
  game.events.push({ type: 'colossus', side: keep.side, x: unit.x, y: unit.y });
}

/** It goes for the nearest enemy on its own half, never crosses the middle, and crumbles as it goes. */
function runColossus(frame: Frame, u: Unit) {
  const { data, game, dt } = frame;
  if (u.hp <= 0) return;
  const side = u.side as Side;
  const stats = statsOfUnit(data, game, u);
  u.hp -= (u.maxHp / data.rules.colossus.lifetime) * dt;
  u.moving = false;
  if (game.time - u.bornAt! < 1.2) {
    u.cooldown = Math.max(0, u.cooldown - dt);
    return;
  }
  // Too big to be frozen or slowed.
  u.cooldown = Math.max(0, u.cooldown - dt);
  const dir = direction(side);
  const middle = data.rules.field.width / 2;
  let target: Unit | undefined;
  let best = Infinity;
  for (const e of foes(frame, side)) {
    if (e.hp <= 0 || (e.x - middle) * dir > stats.range) continue;
    const d = gap(u, e, e.radius);
    if (d < best) {
      best = d;
      target = e;
    }
  }
  if (target && best <= stats.range) {
    u.facing = target.x >= u.x ? 1 : -1;
    if (u.cooldown <= 0) {
      attack(frame, u, stats, { id: target.id, x: target.x, y: target.y, radius: target.radius });
      game.events.push({ type: 'slam', side, x: target.x, y: target.y, radius: stats.abilities.splash?.radius ?? 40 });
    }
    return;
  }
  const x = target ? (dir > 0 ? Math.min(middle, target.x) : Math.max(middle, target.x)) : middle;
  const y = target ? target.y : data.rules.field.depth / 2;
  if (Math.hypot(x - u.x, y - u.y) > 1) moveTo(frame, u, x, y, stats.speed);
}

function runRepairer(frame: Frame, u: Unit) {
  const { data, game, dt } = frame;
  if (u.hp <= 0) return;
  const stats = unitStats(data, game.sides[u.side as Side], u);
  applyStatus(frame, u, stats);
  u.moving = false;
  u.mend!.working = false;
  if (frozen(game, u)) return;
  const { x, y, job } = repairJob(data, game, u);
  if (Math.hypot(x - u.x, y - u.y) > 1) {
    moveTo(frame, u, x, y, stats.speed * slowMultiplier(game, u));
  } else if (job) {
    u.mend!.working = true;
    const up = data.factions[game.sides[u.side as Side].faction].keep.upgrades.repair;
    job.hp = Math.min(job.maxHp, job.hp + frame.game.sides[u.side as Side].keep.upgrades.repair * up.value * dt);
  }
}

/** Whether a side's gatherers may go to this crystal now. */
const reachable = (data: GameData, game: Game, side: Side, id: DepositId) =>
  !(farCrystalsLocked(game, side) && (id === 'rich' || id === 'enemy')) && !crystalUnsafe(data, game, side, id);

/** The first open deposit, in order of preference, with room for one more gatherer. */
function freeDeposit(frame: Frame, u: Unit): DepositId | null {
  const side = u.side as Side;
  const s = frame.game.sides[side];
  const open = frame.data.factions[s.faction].lodge.deposits.filter((d) => (!d.needs || s.keep.upgrades[d.needs]) && reachable(frame.data, frame.game, side, d.id));
  const used = (id: DepositId) =>
    frame.units[side].filter((o) => o !== u && o.hp > 0 && o.gather && o.gather.phase !== 'wait' && o.gather.deposit === id).length;
  return open.find((d) => used(d.id) < d.limit)?.id ?? null;
}

/** Sends a gatherer to a deposit with room, or has it wait at its lodge. */
function assign(frame: Frame, u: Unit) {
  const g = u.gather!;
  const deposit = freeDeposit(frame, u);
  g.phase = deposit ? 'out' : 'wait';
  if (deposit) g.deposit = deposit;
}

/** Gatherers behind their own keep are out of reach of everything. */
const sheltered = (data: GameData, u: Unit) =>
  isCivilian(u) && u.side !== HORDE && (u.x - sideX(data, u.side, data.rules.field.keepX - 10)) * direction(u.side) < 0;

/** Moves toward a point and reports whether it has been reached. */
function moveTo(frame: Frame, u: Unit, x: number, y: number, speed: number): boolean {
  const dx = x - u.x;
  const dy = y - u.y;
  const d = Math.hypot(dx, dy);
  const step = speed * frame.dt;
  if (Math.abs(dx) > 0.5) u.facing = dx > 0 ? 1 : -1;
  u.moving = true;
  if (d <= step) {
    u.x = x;
    u.y = y;
    return true;
  }
  u.x += (dx / d) * step;
  u.y += (dy / d) * step;
  return false;
}

function runGatherer(frame: Frame, u: Unit) {
  const { data, game, dt } = frame;
  const lodge = frame.structureById.get(u.home);
  if (!lodge) return;
  // Only players have gatherers.
  const side = u.side as Side;
  const s = game.sides[side];
  const def = data.factions[s.faction].lodge;
  const bonus = (id: string) => (lodge.upgrades[id] ?? 0) * def.upgrades[id].value;
  const stats = unitStats(data, s, u);
  const maxHp = stats.hp * (1 + bonus('hp'));
  u.hp += maxHp - u.maxHp;
  u.maxHp = maxHp;
  applyStatus(frame, u, stats);

  const g = u.gather!;
  const speed = stats.speed * (1 + bonus('speed')) * slowMultiplier(game, u);
  u.moving = false;
  if (frozen(game, u)) return;
  if ((g.phase === 'out' || g.phase === 'load') && !reachable(data, game, side, g.deposit)) assign(frame, u);
  if (g.phase === 'wait') {
    moveTo(frame, u, lodge.x, lodge.y, speed);
    assign(frame, u);
  } else if (g.phase === 'out') {
    if (g.timer > 0) {
      g.timer -= dt;
      return;
    }
    const spot = depositPosition(data, side, g.deposit);
    if (moveTo(frame, u, spot.x, spot.y + ((u.id % 5) - 2) * 7, speed)) {
      g.phase = 'load';
      g.timer = data.rules.gatherer.loadTime;
    }
  } else if (g.phase === 'load') {
    g.timer -= dt;
    if (g.timer <= 0) {
      g.phase = 'back';
      g.carry = (def.carry + bonus('carry')) * def.deposits.find((d) => d.id === g.deposit)!.carryMultiplier;
    }
  } else if (moveTo(frame, u, lodge.x, lodge.y, speed)) {
    s.crystals += g.carry;
    s.stats.crystalsEarned += g.carry;
    g.carry = 0;
    assign(frame, u);
  }
}

const frozen = (game: Game, u: Unit) => (u.frozenUntil ?? 0) > game.time;

const slowMultiplier = (game: Game, u: Unit) => (u.slowUntil > game.time ? 1 - u.slowFactor : 1);

function applyStatus(frame: Frame, u: Unit, stats: UnitStats) {
  if (u.hp <= 0) return;
  if (stats.regen) restore(frame, u, stats.regen * frame.dt, u.side, u.type);
  if (u.burnUntil > frame.game.time) {
    if (u.burnBy) tally(frame, 'unitDamage', u.burnBy.side, u.burnBy.type, Math.min(u.burnDps * frame.dt, u.hp));
    u.hp -= u.burnDps * frame.dt;
    if (u.side === HORDE && u.burnBy) u.claimBy = killClaim(frame.data, frame.game, u.burnBy.side, u.burnBy.type);
    const source = frame.structureById.get(u.burnHome);
    if (source) source.output += u.burnDps * frame.dt;
    frame.lastHit.set(u.id, u.burnHome);
  }
}

function tally(frame: Frame, what: 'unitDamage' | 'unitHealing', side: Owner, type: string, amount: number) {
  if (side === HORDE || amount <= 0) return;
  const totals = frame.game.sides[side].stats[what];
  totals[type] = (totals[type] ?? 0) + amount;
}

/** Heals a unit, crediting only the health that was actually missing. */
function restore(frame: Frame, u: Unit, amount: number, by: Owner, type: string): number {
  const gained = Math.max(0, Math.min(amount, u.maxHp - u.hp));
  u.hp += gained;
  tally(frame, 'unitHealing', by, type, gained);
  return gained;
}

const gap = (u: Unit, t: { x: number; y: number }, radius: number) => Math.hypot(t.x - u.x, t.y - u.y) - radius - u.radius;

interface Target {
  id: number;
  x: number;
  y: number;
  radius: number;
}

function findTarget(frame: Frame, u: Unit, stats: UnitStats, sight: number): Target | null {
  const { data, game } = frame;
  const stance = u.side === HORDE ? 'advance' : game.sides[u.side].stance;
  // While holding, units do not chase past the rally line.
  let allowed = (_x: number, _d: number) => true;
  if (stance === 'hold' && u.side !== HORDE) {
    const side = u.side;
    const limit = sideX(data, side, data.rules.field.holdX + 60);
    allowed = (x, d) => d <= stats.range + 4 || (x - limit) * direction(side) <= 0;
  }

  let best: Target | null = null;
  let bestScore = Infinity;
  for (const e of foes(frame, u.side)) {
    if (e.hp <= 0 || sheltered(data, e)) continue;
    if (!isCivilian(e) && !stats.def.canHitAir && statsOfUnit(data, game, e).def.flying) continue;
    const d = gap(u, e, e.radius);
    if (d > sight || !allowed(e.x, d)) continue;
    // Armed enemies are dealt with before gatherers.
    const score = d + (isCivilian(e) ? 25 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = { id: e.id, x: e.x, y: e.y, radius: e.radius };
    }
  }
  if (best) return best;
  for (const b of foeStructures(frame, u.side)) {
    if (b.hp <= 0) continue;
    const radius = STRUCTURE_RADIUS[b.kind];
    const d = gap(u, b, radius);
    if (d > sight || !allowed(b.x, d) || d >= bestScore) continue;
    bestScore = d;
    best = { id: b.id, x: b.x, y: b.y, radius };
  }
  return best;
}

function currentTarget(frame: Frame, u: Unit, stats: UnitStats): Target | null {
  const unit = frame.unitById.get(u.targetId);
  if (unit) {
    return unit.hp > 0 && gap(u, unit, unit.radius) <= stats.range ? { id: unit.id, x: unit.x, y: unit.y, radius: unit.radius } : null;
  }
  // Structures are only kept while no enemy unit is closer, so they are searched again.
  return null;
}

function runUnit(frame: Frame, u: Unit) {
  const { data, game, dt } = frame;
  if (u.hp <= 0) return;
  u.moving = false;
  const s = u.side === HORDE ? null : game.sides[u.side];
  const stats = statsOfUnit(data, game, u);
  applyStatus(frame, u, stats);
  if (frozen(game, u)) return;
  const slow = slowMultiplier(game, u);
  u.cooldown = Math.max(0, u.cooldown - dt * slow);
  u.healCooldown = Math.max(0, u.healCooldown - dt);
  u.leapCooldown = Math.max(0, u.leapCooldown - dt);
  u.moving = false;

  const heal = stats.abilities.heal;
  if (heal && u.healCooldown <= 0) healAllies(frame, u, heal);

  // Told to hold, units walk back without stopping to fight: ranged units and healers
  // all the way behind the towers, the others once they are far from the rally line.
  const ranged = stats.range > 40;
  let post = 0;
  if (s?.stance === 'hold') {
    const side = u.side as Side;
    const { holdX, rangedHoldX } = data.rules.field;
    post = sideX(data, side, (ranged ? rangedHoldX : holdX) - (u.id % 7) * 7);
    const limit = ranged ? post : sideX(data, side, holdX + 60);
    if ((u.x - limit) * direction(side) > 2) {
      u.targetId = 0;
      moveTo(frame, u, post, u.y, stats.speed * slow);
      return;
    }
  }

  const sight = heal ? stats.range : Math.max(data.rules.aggroRadius, stats.range + 10);
  const target = currentTarget(frame, u, stats) ?? findTarget(frame, u, stats, sight);
  u.targetId = target?.id ?? 0;
  const speed = stats.speed * slow * (s?.stance === 'charge' ? data.rules.stance.chargeSpeed : 1);

  if (stats.abilities.leap && u.leapCooldown <= 0 && s?.stance !== 'hold') {
    // Landed beside its prey, a wolf stays on it instead of walking back to the front line.
    if (leap(frame, u, stats.abilities.leap)) return;
  }

  if (target && gap(u, target, target.radius) <= stats.range) {
    u.facing = target.x >= u.x ? 1 : -1;
    if (u.cooldown <= 0 && stats.attack > 0) attack(frame, u, stats, target);
    return;
  }

  if (s?.stance === 'hold') {
    // Ranged units only go after enemies that have got behind them.
    const chase = target && (!ranged || (target.x - post) * direction(u.side as Side) < 0);
    if (target && chase) moveTo(frame, u, target.x, target.y, speed);
    else if (Math.abs(u.x - post) > 2) moveTo(frame, u, post, u.y, speed);
    return;
  }
  // Healers stay back instead of walking into the enemy.
  if (heal && foes(frame, u.side).some((e) => !isCivilian(e) && gap(u, e, e.radius) < stats.range + 25)) return;
  // Claimed monsters head for the other side.
  const dir = direction(u.side === HORDE ? game.claim!.side : u.side);
  if (target) moveTo(frame, u, target.x, target.y, speed);
  // Monsters drift towards the middle lane, where the keep stands.
  else moveTo(frame, u, u.x + dir * 50, u.side === HORDE ? u.y + (data.rules.field.depth / 2 - u.y) * 0.3 : u.y, speed);
  u.x = Math.max(data.rules.field.keepX, Math.min(data.rules.field.width - data.rules.field.keepX, u.x));
}

/** A wild monster guards the nest: it fights whoever comes near or attacks, but never strays far. */
function runNest(frame: Frame, u: Unit) {
  const { data, game, dt } = frame;
  if (u.hp <= 0) return;
  const stats = statsOfUnit(data, game, u);
  applyStatus(frame, u, stats);
  u.moving = false;
  if (frozen(game, u)) return;
  const slow = slowMultiplier(game, u);
  u.cooldown = Math.max(0, u.cooldown - dt * slow);

  const nest = nestCentre(data);
  const { leash } = data.invasion;
  // One still far from the nest, on its way home, fights back where it stands.
  const guard = u.stray ? u.post! : Math.hypot(u.x - nest.x, u.y - nest.y) > leash ? u : nest;
  // Gatherers are left alone.
  const near = (e: Unit) => e.hp > 0 && !isCivilian(e) && isFoe(game, HORDE, e.side) && Math.hypot(e.x - guard.x, e.y - guard.y) <= leash;
  const canReach = (e: Unit) => stats.def.canHitAir || !statsOfUnit(data, game, e).def.flying;

  let target: Unit | undefined;
  let best = Math.max(data.rules.aggroRadius, stats.range + 10);
  for (const e of foes(frame, HORDE)) {
    const d = gap(u, e, e.radius);
    if (d <= best && near(e) && canReach(e)) {
      best = d;
      target = e;
    }
  }
  const provoker = frame.unitById.get(game.provoker);
  if (!target && provoker && near(provoker) && canReach(provoker)) target = provoker;

  if (target && gap(u, target, target.radius) <= stats.range) {
    u.facing = target.x >= u.x ? 1 : -1;
    if (u.cooldown <= 0) attack(frame, u, stats, { id: target.id, x: target.x, y: target.y, radius: target.radius });
    return;
  }
  const goal = target && Math.hypot(u.x - guard.x, u.y - guard.y) < leash ? target : u.post!;
  if (Math.hypot(goal.x - u.x, goal.y - u.y) > 2) moveTo(frame, u, goal.x, goal.y, stats.speed * slow);
}

function healAllies(frame: Frame, u: Unit, heal: NonNullable<UnitStats['abilities']['heal']>) {
  const hurt = frame.units[u.side]
    .filter((a) => a.type !== 'colossus' && a.hp > 0 && a.hp < a.maxHp - 1 && (a.healedUntil ?? 0) <= frame.game.time && Math.hypot(a.x - u.x, a.y - u.y) <= heal.range)
    .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)
    .slice(0, heal.targets);
  if (!hurt.length) return;
  u.healCooldown = heal.interval;
  u.attackedAt = frame.game.time;
  const home = frame.structureById.get(u.home);
  for (const a of hurt) {
    a.healedUntil = frame.game.time + frame.data.rules.healGap;
    // Healers gain little from each other, or a group of them could never be killed.
    const share = statsOfUnit(frame.data, frame.game, a).def.abilities?.heal ? frame.data.rules.healerShare : 1;
    const amount = restore(frame, a, heal.amount * share, u.side, u.type);
    if (home) {
      home.xp += amount * frame.data.rules.veterancy.xpPerHeal;
      home.output += amount;
    }
    frame.game.events.push({ type: 'heal', side: u.side, x: a.x, y: a.y });
  }
}

function leap(frame: Frame, u: Unit, ability: { range: number; cooldown: number }) {
  const { data, game } = frame;
  let prey: Unit | null = null;
  let best = Infinity;
  for (const e of foes(frame, u.side)) {
    const def = statsOfUnit(data, game, e).def;
    if (e.hp <= 0 || def.flying || sheltered(data, e) || (!isCivilian(e) && def.range < 40)) continue;
    const d = gap(u, e, e.radius);
    // Fighters who shoot or heal come before gatherers.
    const score = d + (isCivilian(e) ? ability.range : 0);
    if (d > 20 && d <= ability.range && score < best) {
      best = score;
      prey = e;
    }
  }
  if (!prey) return false;
  game.events.push({ type: 'leap', side: u.side, x: u.x, y: u.y });
  u.leapt = { x: u.x, y: u.y, at: game.time };
  u.x = prey.x - (prey.x >= u.x ? 1 : -1) * (prey.radius + u.radius);
  u.y = prey.y;
  u.targetId = prey.id;
  u.leapCooldown = ability.cooldown;
  return true;
}

function attack(frame: Frame, u: Unit, stats: UnitStats, target: Target) {
  const { game } = frame;
  u.cooldown = stats.attackInterval;
  u.attackedAt = game.time;
  const crit = stats.crit > 0 && random(game) < stats.crit;
  const a = stats.abilities;
  const hit: Hit = {
    targetId: target.id,
    side: u.side,
    damage: stats.attack * (crit ? stats.critMult : 1),
    attackType: stats.def.attackType,
    attackerId: u.id,
    home: u.home,
    unitType: u.type,
    melee: !stats.def.projectile,
    siege: stats.siege,
    splash: a.splash?.radius,
    slow: a.slow,
    burn: a.burn,
    pierce: a.pierce,
    lifesteal: a.lifesteal?.fraction,
  };
  if (stats.def.projectile) shoot(frame, stats.def.projectile, u.x, u.y, target, hit);
  else {
    frame.hits.push(hit);
    game.events.push({ type: 'melee', side: u.side, x: target.x, y: target.y });
  }
}

function shoot(frame: Frame, kind: string, x: number, y: number, target: { x: number; y: number }, hit: Hit) {
  const { game } = frame;
  game.projectiles.push({ id: game.nextId++, kind, x, y, tx: target.x, ty: target.y, speed: kind === 'arrow' ? 190 : 130, hit });
  game.events.push({ type: 'shot', side: hit.side, x, y, kind });
}

type Prey = { e: Unit; dist: number; ranged: boolean };
const FOCUS_ORDER: Record<Focus, (a: Prey, b: Prey) => number> = {
  closest: (a, b) => a.dist - b.dist,
  furthest: (a, b) => b.dist - a.dist,
  mostHp: (a, b) => b.e.hp - a.e.hp,
  rangedFirst: (a, b) => Number(b.ranged) - Number(a.ranged),
};

function runDefenses(frame: Frame) {
  const { data, game, dt } = frame;
  for (const list of frame.structures) {
    for (const d of list) {
      if (d.kind !== 'tower' && d.kind !== 'keep') continue;
      d.cooldown = Math.max(0, d.cooldown - dt);
      if (d.cooldown > 0) continue;
      const stats = defenseStats(data, game, d);
      const reach = stats.range + STRUCTURE_RADIUS[d.kind];
      const prey = foes(frame, d.side)
        .map((e) => ({ e, dist: Math.hypot(e.x - d.x, e.y - d.y), ranged: statsOfUnit(data, game, e).def.range >= 40 }))
        .filter((p) => p.e.hp > 0 && p.dist <= reach && !sheltered(data, p.e))
        .sort((a, b) => FOCUS_ORDER[d.focus ?? 'closest'](a, b) || a.dist - b.dist)
        .slice(0, stats.targets);
      if (!prey.length) continue;
      d.cooldown = stats.attackInterval;
      for (const { e } of prey) {
        shoot(frame, stats.projectile, d.x, d.y, e, {
          targetId: e.id, side: d.side, damage: stats.attack, attackType: stats.attackType,
          attackerId: d.id, home: d.kind === 'tower' ? d.id : 0, unitType: d.kind === 'tower' ? d.type : 'keep', melee: false, siege: 1,
          splash: stats.abilities.splash?.radius, slow: stats.abilities.slow, burn: stats.abilities.burn, pierce: stats.abilities.pierce,
        });
      }
    }
  }
}

function runProjectiles(frame: Frame) {
  const { game, dt } = frame;
  game.projectiles = game.projectiles.filter((p) => {
    const target = frame.unitById.get(p.hit.targetId) ?? frame.structureById.get(p.hit.targetId);
    if (target && target.hp > 0) {
      p.tx = target.x;
      p.ty = target.y;
    }
    const dx = p.tx - p.x;
    const dy = p.ty - p.y;
    const d = Math.hypot(dx, dy);
    const move = p.speed * dt;
    if (d > move) {
      p.x += (dx / d) * move;
      p.y += (dy / d) * move;
      return true;
    }
    p.x = p.tx;
    p.y = p.ty;
    frame.hits.push(p.hit);
    if (p.hit.splash) game.events.push({ type: 'impact', side: p.hit.side, x: p.tx, y: p.ty, kind: p.kind, radius: p.hit.splash });
    return false;
  });
}

function multiplier(data: GameData, attackType: string, armor: string): number {
  return (data.matchups.multipliers as Record<string, Record<string, number>>)[attackType][armor];
}

function damageUnit(frame: Frame, e: Unit, hit: Hit, scale: number) {
  const { data, game } = frame;
  if (e.hp <= 0) return;
  const stats = statsOfUnit(data, game, e);
  if (stats.dodge > 0 && random(game) < stats.dodge) return;
  let damage = hit.damage * scale * multiplier(data, hit.attackType, stats.def.armorType);
  if (e.side !== HORDE && game.sides[e.side].stance === 'charge' && !isCivilian(e)) damage *= data.rules.stance.chargeDamageTaken;
  credit(frame, hit, Math.min(damage, e.hp));
  e.hp -= damage;
  e.struckAt = game.time;
  frame.lastHit.set(e.id, hit.home);
  frame.lastHitBy.set(e.id, hit.side);
  if (e.side === HORDE) {
    e.claimBy = killClaim(data, game, hit.side, hit.unitType);
    if (e.claimBy !== undefined) game.provoker = hit.attackerId;
  }
  if (hit.slow) {
    e.slowUntil = game.time + hit.slow.duration;
    e.slowFactor = hit.slow.factor;
  }
  if (hit.burn) {
    e.burnUntil = game.time + hit.burn.duration;
    e.burnDps = hit.burn.dps;
    e.burnHome = hit.home;
    e.burnBy = { side: hit.side, type: hit.unitType };
  }
  if (hit.melee) afterMelee(frame, hit, damage, stats.thorns, e.side, e.type);
}

/** Damage statistics and experience for the building that trained the attacker. */
function credit(frame: Frame, hit: Hit, damage: number) {
  if (hit.side === HORDE) return;
  const stats = frame.game.sides[hit.side].stats;
  stats.unitDamage[hit.unitType] = (stats.unitDamage[hit.unitType] ?? 0) + damage;
  const home = frame.structureById.get(hit.home);
  if (home) home.xp += damage * frame.data.rules.veterancy.xpPerDamage;
  // Towers and keeps have no home; their shots carry their own id.
  const source = home ?? frame.structureById.get(hit.attackerId);
  if (source) source.output += damage;
}

function afterMelee(frame: Frame, hit: Hit, damage: number, thorns: number, defender: Owner, defenderType: string) {
  const attacker = frame.unitById.get(hit.attackerId);
  if (!attacker) return;
  if (hit.lifesteal) restore(frame, attacker, damage * hit.lifesteal, attacker.side, attacker.type);
  if (thorns > 0) {
    tally(frame, 'unitDamage', defender, defenderType, Math.min(damage * thorns, attacker.hp));
    attacker.hp -= damage * thorns;
    if (attacker.side === HORDE) attacker.claimBy = killClaim(frame.data, frame.game, defender, defenderType);
    attacker.struckAt = frame.game.time;
  }
}

function resolveHit(frame: Frame, hit: Hit) {
  const { data, game } = frame;
  const unit = frame.unitById.get(hit.targetId);
  const structure = unit ? undefined : frame.structureById.get(hit.targetId);
  const centre = unit ?? structure;
  if (!centre) return;

  if (unit) damageUnit(frame, unit, hit, 1);
  else if (structure && structure.hp > 0) {
    let shutters = 1;
    if (!hit.melee && (structure.kind === 'keep' || structure.kind === 'tower')) {
      const faction = data.factions[game.sides[structure.side].faction];
      const ward = (structure.kind === 'keep' ? faction.keep.upgrades : faction.towerUpgrades).ward;
      shutters = 1 - (structure.upgrades.ward ?? 0) * (ward?.value ?? 0);
    }
    const damage = hit.damage * hit.siege * multiplier(data, hit.attackType, 'fortified') * shutters;
    credit(frame, hit, Math.min(damage, structure.hp));
    if (structure.kind === 'keep') game.sides[structure.side].stats.keepDamage += damage;
    structure.hp -= damage;
    structure.attackedAt = game.time;
    if (hit.melee) {
      const thorns = structure.kind === 'tower' || structure.kind === 'keep' ? defenseStats(data, game, structure).thorns : 0;
      afterMelee(frame, hit, damage, thorns, structure.side, structure.kind === 'tower' ? structure.type : structure.kind);
    }
  }

  if (hit.splash) {
    for (const e of foes(frame, hit.side)) {
      if (e !== unit && Math.hypot(e.x - centre.x, e.y - centre.y) <= hit.splash + e.radius) {
        damageUnit(frame, e, { ...hit, melee: false }, 0.6);
      }
    }
  }
  if (hit.pierce && unit) {
    const dir = hit.side === HORDE ? 1 : direction(hit.side);
    let left = hit.pierce.extra;
    for (const e of foes(frame, hit.side)) {
      if (left <= 0) break;
      const ahead = (e.x - unit.x) * dir;
      if (e !== unit && e.hp > 0 && ahead > 0 && ahead <= hit.pierce.length && Math.abs(e.y - unit.y) < 9) {
        damageUnit(frame, e, hit, 0.7);
        left--;
      }
    }
  }
}

function runZones(frame: Frame) {
  const { game, dt } = frame;
  const inside = (z: Zone, u: Unit) => Math.hypot(u.x - z.x, u.y - z.y) <= z.radius + u.radius;
  game.zones = game.zones.filter((z) => {
    if (game.time < z.start) return true;
    if (z.kind === 'meteor') {
      let killed = 0;
      for (const u of foes(frame, z.side)) {
        if (u.hp <= 0 || !inside(z, u) || sheltered(frame.data, u)) continue;
        frame.lastHitBy.set(u.id, z.side);
        frame.struckByPower.add(u.id);
        u.claimBy = undefined;
        u.hp -= z.amount;
        u.struckAt = game.time;
        if (u.hp <= 0) killed++;
      }
      const stats = game.sides[z.side].stats;
      stats.bestMeteor = Math.max(stats.bestMeteor, killed);
      game.events.push({ type: 'impact', side: z.side, x: z.x, y: z.y, kind: 'meteor', radius: z.radius });
      return false;
    }
    if (z.kind === 'healRain') {
      for (const u of frame.units[z.side]) if (inside(z, u)) restore(frame, u, z.amount * dt, z.side, 'rain');
    } else {
      for (const u of foes(frame, z.side)) if (inside(z, u) && !sheltered(frame.data, u)) u.frozenUntil = z.end;
    }
    return game.time < z.end;
  });
}

/** Gently pushes overlapping allies apart so armies stay readable. */
function separate(frame: Frame) {
  const depth = frame.data.rules.field.depth;
  for (const list of frame.units) {
    const sorted = list.filter((u) => !isCivilian(u) && u.hp > 0).sort((a, b) => a.x - b.x || a.id - b.id);
    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i];
      for (let j = i + 1; j < sorted.length && sorted[j].x - a.x < 9; j++) {
        const b = sorted[j];
        const min = (a.radius + b.radius) * 0.9;
        const dy = b.y - a.y;
        if (Math.hypot(b.x - a.x, dy) >= min) continue;
        const push = 8 * frame.dt * (dy > 0 || (dy === 0 && b.id > a.id) ? 1 : -1);
        a.y = Math.max(0, Math.min(depth, a.y - push));
        b.y = Math.max(0, Math.min(depth, b.y + push));
      }
    }
  }
}

function removeDead(frame: Frame) {
  const { data, game } = frame;
  const reward = (side: Side, gold: number) => {
    const s = game.sides[side];
    s.gold += gold;
    s.stats.goldEarned += gold;
  };
  /** Losses fill the commander meter, which helps whoever is behind. */
  const rally = (side: Side, amount: number) => {
    const s = game.sides[side];
    s.meter = Math.min(data.rules.meter.max, s.meter + amount);
  };

  for (const s of game.sides) {
    for (let i = 0; i < s.plots.length + s.towers.length; i++) {
      const list = i < s.plots.length ? s.plots : s.towers;
      const index = i < s.plots.length ? i : i - s.plots.length;
      const b = list[index];
      if (!b || b.hp > 0) continue;
      list[index] = null;
      if (b.kind === 'spawner') game.sides[b.side].breached = true;
      reward(other(b.side), b.spent.gold * 0.25);
      rally(b.side, data.rules.meter.perBuilding);
      game.events.push({ type: 'destroyed', side: b.side, x: b.x, y: b.y, kind: b.kind });
      if (b.kind === 'lodge') for (const u of game.units) if (u.home === b.id) u.hp = 0;
    }
  }

  game.units = game.units.filter((u) => {
    if (u.hp > 0) return true;
    if (u.side === HORDE) addClaimPoints(data, game, u);
    const value = statsOfUnit(data, game, u).def.value;
    const killer = frame.lastHitBy.get(u.id) ?? (u.side === HORDE ? HORDE : other(u.side));
    if (killer !== HORDE) {
      // Monsters pay no bounty, only experience.
      reward(killer, u.side === HORDE ? 0 : value * data.rules.bountyScale * (u.promoted ? 1.5 : 1));
      game.sides[killer].stats.kills++;
    }
    if (u.side !== HORDE) {
      game.sides[u.side].stats.losses++;
      if (!frame.struckByPower.has(u.id)) rally(u.side, value * data.rules.meter.gainPerXp);
    }
    const home = frame.structureById.get(frame.lastHit.get(u.id) ?? 0);
    if (home) home.xp += value * data.rules.veterancy.xpPerKill;
    game.events.push({ type: 'death', side: u.side, x: u.x, y: u.y, unit: u.type, promoted: u.promoted });
    return false;
  });
}

function runVeterancy({ data, game }: Frame) {
  const { levels, towerLevels } = data.rules.veterancy;
  for (const s of game.sides) {
    for (const b of [...s.plots, ...s.towers]) {
      if (!b || (b.kind !== 'spawner' && b.kind !== 'tower')) continue;
      const needed = b.kind === 'tower' ? towerLevels : levels;
      if (b.level > needed.length || b.xp < needed[b.level - 1]) continue;
      b.level++;
      s.stats.maxLevel = Math.max(s.stats.maxLevel, b.level);
      if (b.kind === 'tower') {
        const max = structureMaxHp(data, game, b);
        b.hp += max - b.maxHp;
        b.maxHp = max;
      } else refreshTrained(data, game, b);
      game.events.push({ type: 'levelup', side: b.side, x: b.x, y: b.y });
    }
  }
}

function checkWinner({ data, game }: Frame, keepBefore: number[]) {
  const [a, b] = game.sides.map((s) => s.keep.hp);
  const timeUp = game.time >= data.rules.pacing.hardEnd;
  if (a > 0 && b > 0 && !timeUp) return;
  if (a > 0 !== b > 0) game.winner = a > 0 ? 0 : 1;
  else {
    const score = timeUp && a > 0 ? game.sides.map((s) => s.keep.hp / s.keep.maxHp) : keepBefore;
    game.winner = score[0] > score[1] ? 0 : score[1] > score[0] ? 1 : 'draw';
  }
}
