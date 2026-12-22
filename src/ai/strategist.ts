import { crystalUnsafe } from '../sim/danger';
import { defenseStats, statsOfUnit } from '../sim/stats';
import { STRUCTURE_RADIUS } from '../sim/step';
import type { Cost, GameData, StrategistParams } from '../data/types';
import { type Command, buildCost, freeTowerSlot, mercenaryPrice, pendingPerks, quote, upgradesFor } from '../sim/commands';
import { allegiance, atRift, isFoe } from '../sim/invasion';
import { direction, sideX } from '../sim/layout';
import { random } from '../sim/rng';
import { type Game, HORDE, type Side, type Stance, type Unit, isCivilian } from '../sim/types';
import { type Brain, count, freeSlot, type Issue } from './brain';
import { armyProfile, armyValue, baseStats, damagePerSecond, matchup, type Profile, spawnerStrength, toughness } from './evaluate';

interface Plan {
  command: Command;
  /** Expected gain per gold; the best one is bought, or saved up for. */
  score: number;
}

export function strategistBrain(params: StrategistParams, seed: number): Brain {
  const rng = { rng: seed };
  const luck = new Map<string, number>();

  /** What had been earned when saving for the Colossus began. */
  let savingFrom: number | undefined;
  /** Towers bought so far, and the last change of stance. */
  const state = { towerBuys: 0, stanceAt: -99 };

  /** A random taste per building type, so sloppy players stay consistently sloppy for a while. */
  const taste = (key: string) => {
    if (!luck.has(key)) luck.set(key, 1 + (random(rng) - 0.5) * 2 * params.noise);
    return luck.get(key)!;
  };

  return {
    interval: params.interval,
    think(data, game, side, raw) {
      const issue: Issue = (c) => {
        const done = raw(c);
        if (done && c.type === 'tower') state.towerBuys++;
        return done;
      };
      const enemy = (1 - side) as Side;
      const threats = armyProfile(data, game, enemy);
      choosePerks(data, game, side, threats, issue);
      // Stopping everything to save for the Colossus cost more than it gave, so a little is put aside instead.
      const own = game.sides[side];
      let fund = 0;
      const giants = data.factions[own.faction].keep.upgrades.colossus;
      const bought = own.keep.upgrades.colossus ?? 0;
      // The next Colossus is bought once the last one has woken.
      if (params.colossus && game.time >= params.colossus && bought < giants.levels && (own.colossusRisen ?? 0) >= bought) {
        const buy: Command = { type: 'upgrade', group: 'keep', index: 0, upgrade: 'colossus' };
        if (quote(data, game, side, buy).ok) {
          issue(buy);
          savingFrom = undefined;
        } else {
          savingFrom ??= own.stats.goldEarned;
          fund = Math.min(giants.gold[bought], (own.stats.goldEarned - savingFrom) * params.saveShare);
        }
      }
      // Gold that has nowhere else to go hires mercenaries.
      if (!own.plots.includes(null) && own.gold - fund >= mercenaryPrice(data, own)) issue({ type: 'mercenaries' });
      const saving = params.elite > 0 && raiseElite(data, game, side, params.elite, issue);
      for (let i = 0; i < 4 && !saving; i++) {
        if (!spend(data, game, side, threats, issue, params, taste, fund, state.towerBuys)) break;
        if (random(rng) < 0.3) luck.clear();
      }
      if (params.opportunist) strike(data, game, side, issue, fund);
      usePowers(data, game, side, issue, params);
      if (params.aim) aimTowers(data, game, side, issue);
      if (params.smartStance && game.time - state.stanceAt >= (params.stanceEvery ?? 0)) {
        chooseStance(data, game, side, (c) => {
          const done = issue(c);
          if (done) state.stanceAt = game.time;
          return done;
        }, params.holdBelow, params.opportunist ? 1.25 : 1.6);
      }
    },
  };
}

/** Whether the enemy's army is weak enough to be attacked in force. */
const opening = (data: GameData, game: Game, side: Side) => {
  const own = armyValue(data, game, side);
  return own > 150 && own > armyValue(data, game, (1 - side) as Side) * 1.25;
};

/** Throws everything in while the enemy is weak. */
function strike(data: GameData, game: Game, side: Side, issue: Issue, fund: number) {
  if (!opening(data, game, side)) return;
  const s = game.sides[side];
  for (const [id, power] of Object.entries(data.factions[s.faction].powers)) {
    if (power.kind === 'reinforce' && s.meter >= power.cost) issue({ type: 'power', power: id, x: 0, y: 0 });
  }
  if (s.gold - fund >= mercenaryPrice(data, s)) issue({ type: 'mercenaries' });
}

/**
 * With crystals to spare, a duplicate building makes way for a Golem Forge.
 * Returns true while the gold for it is being put aside.
 */
function raiseElite(data: GameData, game: Game, side: Side, wanted: number, issue: Issue): boolean {
  const s = game.sides[side];
  const plots = s.plots;
  if (plots.filter((b) => b?.type === 'forge').length >= wanted || !data.factions[s.faction].spawners.forge) return false;
  if (!plots.some((b) => b?.kind === 'lodge')) return false;
  const same = (type: string) => plots.filter((b) => b?.type === type).length;
  let spare = plots.findIndex((b) => !b);
  if (spare < 0) {
    // The cheapest of the most repeated buildings goes.
    const repeated = plots.flatMap((b, i) => (b?.kind === 'spawner' && b.type !== 'forge' && same(b.type) > 1 ? [{ b, i }] : []));
    repeated.sort((a, c) => same(c.b.type) - same(a.b.type) || a.b.level - c.b.level);
    spare = repeated[0]?.i ?? -1;
  }
  if (spare < 0) return false;
  const price = buildCost(data, s, 'plot', 'forge');
  if (s.crystals < price.crystals) return false;
  if (s.gold < price.gold) return true;
  if (plots[spare]) issue({ type: 'demolish', group: 'plot', index: spare });
  issue({ type: 'build', plot: spare, building: 'forge' });
  return false;
}

/** Shoots past the front line when ranged attackers stand behind it. */
export function aimTowers(data: GameData, game: Game, side: Side, issue: Issue) {
  const s = game.sides[side];
  const defenses = [{ t: s.keep, group: 'keep' as const, index: 0 }, ...s.towers.map((t, index) => ({ t, group: 'tower' as const, index }))];
  for (const { t, group, index } of defenses) {
    if (!t) continue;
    const reach = defenseStats(data, game, t).range + STRUCTURE_RADIUS[t.kind];
    const near = game.units.filter((u) => isFoe(side, allegiance(u)) && u.hp > 0 && Math.hypot(u.x - t.x, u.y - t.y) <= reach);
    const ranged = near.filter((u) => statsOfUnit(data, game, u).def.range >= 40).length;
    const focus = ranged > 0 && ranged < near.length ? 'rangedFirst' : 'closest';
    if ((t.focus ?? 'closest') !== focus) issue({ type: 'target', group, index, focus });
  }
}

export function choosePerks(data: GameData, game: Game, side: Side, threats: Profile[], issue: Issue) {
  const s = game.sides[side];
  s.towers.forEach((t, plot) => {
    const options = t && pendingPerks(data, game, t);
    if (options) issue({ type: 'perk', group: 'tower', plot, perk: options[plot % options.length] });
  });
  s.plots.forEach((b, plot) => {
    const options = b && pendingPerks(data, game, b);
    if (!b || !options) return;
    const unit = data.factions[s.faction].spawners[b.type].unit;
    const value = (perk: string) => {
      // Compare the unit with and without the perk.
      const before = baseStats(data, game, side, unit);
      const perked = data.factions[s.faction].perks[perk];
      const next = { ...before };
      for (const e of perked.effects ?? []) {
        if (e.stat === 'attackSpeed') next.attackInterval /= 1 + e.value;
        const key = e.stat as 'hp' | 'attack' | 'range' | 'speed' | 'dodge' | 'crit' | 'regen';
        if (key in next) next[key] = e.op === 'mul' ? next[key] * (1 + e.value) : next[key] + e.value;
      }
      next.abilities = { ...before.abilities, ...perked.abilities };
      const gain = Math.sqrt((damagePerSecond(next) * toughness(next)) / (damagePerSecond(before) * toughness(before) || 1));
      return gain * matchup(data, next, threats);
    };
    const best = [...options].sort((a, c) => value(c) - value(a))[0];
    issue({ type: 'perk', plot, perk: best });
  });
}

/** Buys the most worthwhile thing. Returns false when saving up or nothing is left. */
function spend(
  data: GameData,
  game: Game,
  side: Side,
  threats: Profile[],
  issue: Issue,
  params: StrategistParams,
  taste: (key: string) => number,
  /** Gold not to be touched. */
  fund: number,
  towerBuys: number,
): boolean {
  const s = game.sides[side];
  const faction = data.factions[s.faction];
  const plot = freeSlot(s.plots);
  const spawners = s.plots.filter((b) => b?.kind === 'spawner').length;
  const lodges = s.plots.filter((b) => b?.kind === 'lodge').length;
  const mines = count(s.mines);
  const reserved = lodges === 0 && params.maxLodges > 0 ? 1 : 0;
  const open = s.plots.filter((b) => !b).length;
  const plans: Plan[] = [];
  const add = (command: Command, score: number) => plans.push({ command, score });
  const per100 = (cost: Cost) => 100 / (cost.gold + 2 * cost.crystals);

  const wantedMines = Math.min(params.maxMines, params.startMines + Math.floor(game.time / params.mineEvery));
  const dir = direction(side);
  const threatened = game.units.some((u) => isFoe(side, allegiance(u)) && (u.x - sideX(data, side, data.rules.field.homeCrystalX)) * dir < 0);
  if (mines < wantedMines && (spawners >= 2 || mines === 0) && !threatened) add({ type: 'mine', slot: freeSlot(s.mines) }, 100);
  if (plot >= 0 && lodges < 1 && game.time >= params.lodgeAt && spawners >= 3) add({ type: 'build', plot, building: 'lodge' }, 90);
  if (plot >= 0 && lodges >= 1 && lodges < params.maxLodges && spawners >= 6 && s.crystals < 30 && game.time > params.lodgeAt * 3) {
    add({ type: 'build', plot, building: 'lodge' }, 2);
  }
  // Cut off from the home crystals, gatherers need somewhere safe to work.
  if (params.safeCrystals && lodges > 0 && crystalUnsafe(data, game, side, 'home')) add({ type: 'upgrade', group: 'keep', index: 0, upgrade: 'crystal' }, 85);
  const towersWanted = game.time >= params.towerAt ? params.towers + (threatened ? 1 : 0) : threatened && game.time > 90 ? 1 : 0;
  const towerSlot = freeTowerSlot(game, s);
  if (towerSlot >= 0 && count(s.towers) < Math.min(s.towers.length, towersWanted) && towerBuys < (params.towerBuys ?? Infinity)) {
    const towers = Object.entries(faction.towers);
    const armored = threats.reduce((n, p) => n + (p.stats.def.armorType === 'plate' || p.stats.def.armorType === 'stone' ? p.weight : -p.weight), 0);
    const pick = towers.find(([, t]) => (armored > 0 ? t.attackType === 'magic' : t.attackType !== 'magic')) ?? towers[0];
    add({ type: 'tower', slot: towerSlot, tower: pick[0] }, threatened ? 80 : 3);
  }

  // Buildings, scored against what the opponent is fielding.
  const ids = Object.keys(faction.spawners);
  const average = ids.reduce((n, id) => n + spawnerStrength(data, game, side, id), 0) / ids.length;
  const frontline = s.plots.filter((b) => b?.kind === 'spawner' && baseStats(data, game, side, faction.spawners[b.type].unit).range < 40).length;
  const values: Record<string, number> = {};
  for (const id of ids) {
    const def = faction.spawners[id];
    const unit = baseStats(data, game, side, def.unit);
    const same = s.plots.filter((b) => b?.type === id).length;
    let value = Math.sqrt(spawnerStrength(data, game, side, id) / average) * matchup(data, unit, threats) ** params.counterWeight;
    if (unit.abilities.heal) value = Math.min(1.3, frontline * 0.3) / (1 + same);
    else if (unit.range >= 40 && frontline === 0) value *= 0.6;
    if (unit.def.flying && threats.length && threats.every((t) => !t.stats.def.canHitAir)) value *= 2;
    value = (value * taste(id) * (def.aiWeight ?? 1) ** (params.weightPower ?? 1)) / (1 + params.diversity * same);
    value *= params.weights?.[id] ?? 1;
    values[id] = value;
    const needsCrystals = def.crystals > 0 && lodges === 0;
    if (open > reserved && !needsCrystals) add({ type: 'build', plot, building: id }, value * 1.6 * per100(buildCost(data, s, 'plot', id)) ** (threatened ? 0.8 : 0.35));
  }

  // Research and upgrades, worth more the more buildings they affect.
  if (spawners >= 4) {
    s.plots.forEach((b, plot) => {
      if (b?.kind !== 'spawner') return;
      for (const track of faction.research.units[faction.spawners[b.type].unit] ?? []) {
        const level = b.research[track] ?? 0;
        if (level >= faction.research.cost.gold.length) continue;
        const stat = faction.research.tracks[track].stat;
        const flyers = threats.some((p) => p.stats.def.flying);
        const gain = stat === 'speed' ? 0.06 : stat === 'range' ? 0.15 : stat === 'regen' ? 0.12 : stat === 'airDamage' ? (flyers ? 0.3 : 0.01) : 0.22;
        const cost = { gold: faction.research.cost.gold[level], crystals: faction.research.cost.crystals[level] };
        // An opportunist puts its research into the units that counter what it faces.
        const counter = params.opportunist ? matchup(data, baseStats(data, game, side, faction.spawners[b.type].unit), threats) : 1;
        add({ type: 'research', plot, track }, params.upgradeBias * counter * (values[b.type] ?? 1) * gain * per100(cost) * 1.6);
      }
    });
    const gains: Record<string, number> = { spawnSpeed: 0.2, twin: 0.18, promote: 0.12, hp: threatened ? 0.06 : 0.01 };
    s.plots.forEach((b, index) => {
      if (b?.kind !== 'spawner') return;
      for (const [upgrade, def] of Object.entries(upgradesFor(data, game, b))) {
        const level = b.upgrades[upgrade] ?? 0;
        if (level >= def.levels) continue;
        const cost = { gold: def.gold[level], crystals: def.crystals[level] };
        const score = params.upgradeBias * (gains[upgrade] ?? 0.05) * (values[b.type] ?? 1) * per100(cost) * 1.6;
        add({ type: 'upgrade', group: 'plot', index, upgrade }, score);
      }
    });
  }
  s.mines.forEach((m, index) => {
    const level = m?.upgrades.income ?? 0;
    const def = faction.goldMine.upgrades.income;
    if (m && level < def.levels && game.time < 600 && spawners >= 6 && !threatened) {
      add({ type: 'upgrade', group: 'mine', index, upgrade: 'income' }, 1.6 * params.upgradeBias * per100({ gold: def.gold[level], crystals: def.crystals[level] }));
    }
  });
  s.plots.forEach((b, index) => {
    if (b?.kind !== 'lodge') return;
    for (const [upgrade, def] of Object.entries(faction.lodge.upgrades)) {
      const level = b.upgrades[upgrade] ?? 0;
      if (level < def.levels && upgrade !== 'hp' && s.crystals < 120 && spawners >= 5) {
        add({ type: 'upgrade', group: 'plot', index, upgrade }, 0.9 * params.upgradeBias * per100({ gold: def.gold[level], crystals: def.crystals[level] }));
      }
    }
  });
  if (game.time > params.towerAt) {
    s.towers.forEach((t, index) => {
      if (!t) return;
      for (const [upgrade, def] of Object.entries(faction.towerUpgrades)) {
        const level = t.upgrades[upgrade] ?? 0;
        if (level >= def.levels || Object.values(t.upgrades).reduce((n, l) => n + l, 0) >= (params.towerUpgrades ?? Infinity)) continue;
        const cost = { gold: def.gold[level], crystals: def.crystals[level] };
        add({ type: 'upgrade', group: 'tower', index, upgrade }, (threatened ? 0.12 : 0.03) * per100(cost));
      }
    });
  }
  // Spare gold also goes into the keep.
  if ((threatened && s.keep.hp < s.keep.maxHp * 0.9) || s.gold > 900) {
    for (const [upgrade, def] of Object.entries(faction.keep.upgrades)) {
      if (upgrade === 'colossus') continue;
      const level = s.keep.upgrades[upgrade] ?? 0;
      if (level >= def.levels) continue;
      add({ type: 'upgrade', group: 'keep', index: 0, upgrade }, 0.2 * per100({ gold: def.gold[level], crystals: def.crystals[level] }));
    }
  }

  plans.sort((a, b) => b.score - a.score);
  for (const plan of plans) {
    const q = quote(data, game, side, plan.command);
    if (q.ok) return s.gold - q.cost.gold >= fund && issue(plan.command);
    // Missing crystals must not block all spending, but short gold is worth saving for.
    if (q.reason === 'Not enough gold') return false;
  }
  if (params.rebuild && plot < 0 && s.gold > 900) return rebuild(data, game, side, values, issue);
  return false;
}

/** Replaces the worst building when the opponent's army has changed and money is piling up. */
function rebuild(data: GameData, game: Game, side: Side, values: Record<string, number>, issue: Issue): boolean {
  const s = game.sides[side];
  const best = Object.keys(values).sort((a, b) => values[b] - values[a])[0];
  let worst = -1;
  s.plots.forEach((b, i) => {
    if (b?.kind === 'spawner' && b.level === 1 && (worst < 0 || values[b.type] < values[s.plots[worst]!.type])) worst = i;
  });
  if (worst < 0 || values[best] < values[s.plots[worst]!.type] * 1.5) return false;
  if (s.crystals < data.factions[s.faction].spawners[best].crystals) return false;
  return issue({ type: 'demolish', group: 'plot', index: worst }) && issue({ type: 'build', plot: worst, building: best });
}

/** The position that covers the most unit value. */
export function bestCluster(units: Unit[], radius: number, weigh: (u: Unit) => number) {
  let best = { x: 0, y: 0, total: 0, count: 0 };
  for (const c of units) {
    let total = 0;
    let n = 0;
    for (const u of units) {
      if (Math.hypot(u.x - c.x, u.y - c.y) <= radius * 0.9) {
        total += weigh(u);
        n++;
      }
    }
    if (total > best.total) best = { x: c.x, y: c.y, total, count: n };
  }
  return best;
}

export function usePowers(data: GameData, game: Game, side: Side, issue: Issue, params: StrategistParams) {
  const s = game.sides[side];
  const faction = data.factions[s.faction];
  const foes = game.units.filter((u) => isFoe(side, allegiance(u)) && !isCivilian(u));
  const own = game.units.filter((u) => u.side === side && !isCivilian(u));
  const valueOf = (u: Unit) => statsOfUnit(data, game, u).def.value;
  // Enemies holding the open rift matter more.
  const contested = (u: Unit) => valueOf(u) * (game.rift && u.side !== HORDE && atRift(data, u.side, u) ? 1.5 : 1);
  // Reinforcements are kept for when the enemy is at the door.
  const threats = foes.filter((u) => (u.x - sideX(data, side, data.rules.field.holdX + 80)) * direction(side) < 0).length;
  for (const [id, power] of Object.entries(faction.powers)) {
    if (s.meter < power.cost) continue;
    if (power.kind === 'reinforce') {
      if (threats >= 5) issue({ type: 'power', power: id, x: 0, y: 0 });
      continue;
    }
    if (power.kind === 'meteor') {
      // It cannot hit flyers.
      const c = bestCluster(foes.filter((u) => !statsOfUnit(data, game, u).def.flying), power.radius, contested);
      if (c.count < params.meteorMin) continue;
      // Aim ahead of the marching group.
      const lead = params.smartStance ? -direction(side) * (power.delay ?? 0) * 15 : 0;
      issue({ type: 'power', power: id, x: c.x + lead, y: c.y });
    } else if (power.kind === 'healRain') {
      const c = bestCluster(own, power.radius, (u) => (1 - u.hp / u.maxHp) * valueOf(u));
      // The meter is better spent on reinforcements, so lesser spells wait for a big moment.
      if (c.total > (params.opportunist ? 150 : 45)) issue({ type: 'power', power: id, x: c.x, y: c.y });
    } else {
      const c = bestCluster(foes, power.radius, contested);
      const near = (c.x - data.rules.field.width / 2) * direction(side) < 0;
      if (c.count >= (params.opportunist ? 14 : 6) && near) issue({ type: 'power', power: id, x: c.x, y: c.y });
    }
  }
}

export function chooseStance(data: GameData, game: Game, side: Side, issue: Issue, holdBelow: number, chargeAt: number) {
  const own = armyValue(data, game, side);
  const foe = armyValue(data, game, (1 - side) as Side);
  let stance: Stance = own < foe * holdBelow ? 'hold' : own > foe * chargeAt && own > 150 ? 'charge' : 'advance';
  issue({ type: 'stance', stance });
}
