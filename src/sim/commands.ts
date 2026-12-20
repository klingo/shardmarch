import { direction, sideX } from './layout';
import type { Cost, GameData, LodgeDef, UpgradeDef } from '../data/types';
import { createStructure } from './create';
import { structureMaxHp, unitStats } from './stats';
import { type Focus, type Game, type Side, type SideState, type Stance, type Structure, isCivilian } from './types';

export type Group = 'plot' | 'mine' | 'tower' | 'keep';

export type Command =
  | { type: 'build'; plot: number; building: string } // spawner id or "lodge"
  | { type: 'mine'; slot: number }
  | { type: 'tower'; slot: number; tower: string }
  | { type: 'upgrade'; group: Group; index: number; upgrade: string }
  | { type: 'research'; plot: number; track: string }
  | { type: 'target'; group: 'tower' | 'keep'; index: number; focus: Focus }
  | { type: 'demolish'; group: Exclude<Group, 'keep'>; index: number }
  | { type: 'perk'; plot: number; perk: string; group?: 'tower' } // plot is the slot in that group
  | { type: 'stance'; stance: Stance }
  | { type: 'power'; power: string; x: number; y: number }
  | { type: 'mercenaries' };

export interface Quote {
  ok: boolean;
  cost: Cost;
  reason?: string;
}

const FREE: Cost = { gold: 0, crystals: 0 };

/** Gatherers a deposit takes. One opened by a keep upgrade has room for one more per level. */
export const depositRoom = (s: SideState, d: LodgeDef['deposits'][number]) => d.limit * (d.needs ? (s.keep.upgrades[d.needs] ?? 0) : 1);

/** As many lodges as the deposits can employ when every lodge is fully upgraded. */
export function maxLodges(lodge: LodgeDef): number {
  // The Keep Crystal is an extra, so it does not allow more lodges.
  const places = lodge.deposits.reduce((n, d) => n + (d.needs ? 0 : d.limit), 0);
  const crew = lodge.gatherers + lodge.upgrades.count.levels * lodge.upgrades.count.value;
  return Math.max(1, Math.floor(places / crew));
}

/** Seconds until a tower plot can be built on again. */
export const towerWait = (game: Game, s: SideState, slot: number) => Math.max(0, (s.towerReadyAt?.[slot] ?? 0) - game.time);

/** The first tower plot that is empty and ready, or -1. */
export const freeTowerSlot = (game: Game, s: SideState) => s.towers.findIndex((t, i) => !t && towerWait(game, s, i) === 0);

/** A tower pulled down this soon after being hit counts as lost, so that demolishing is no way round the wait. */
const UNDER_FIRE = 5;

/** The price of one more building. It rises with each of the same type already standing, except for Gold Mines. */
export function buildCost(data: GameData, s: SideState, group: Exclude<Group, 'keep'>, id: string): Cost {
  const f = data.factions[s.faction];
  const def = group === 'mine' ? f.goldMine : group === 'tower' ? f.towers[id] : id === 'lodge' ? f.lodge : f.spawners[id];
  if (group === 'mine') return { gold: def.gold, crystals: def.crystals };
  const list = group === 'tower' ? s.towers : s.plots;
  const owned = list.filter((b) => b?.type === id).length;
  const factor = data.rules.duplicateCostFactor ** owned;
  return { gold: Math.round(def.gold * factor), crystals: Math.round(def.crystals * factor) };
}

export const mercenaryPrice = (data: GameData, s: SideState) =>
  Math.round(data.factions[s.faction].mercenaries.gold * data.factions[s.faction].mercenaries.priceGrowth ** (s.hired ?? 0));

/** Whether the unit cap leaves room for a squad. */
function fits(data: GameData, game: Game, side: Side, squad: Record<string, number>) {
  const size = Object.values(squad).reduce((a, b) => a + b, 0);
  return game.units.filter((u) => u.side === side && !isCivilian(u)).length + size <= data.rules.unitCap;
}

export function structureAt(game: Game, side: Side, group: Group, index: number): Structure | null {
  const s = game.sides[side];
  if (group === 'keep') return s.keep;
  return (group === 'plot' ? s.plots : group === 'mine' ? s.mines : s.towers)[index] ?? null;
}

export function upgradesFor(data: GameData, game: Game, s: Structure): Record<string, UpgradeDef> {
  const f = data.factions[game.sides[s.side].faction];
  if (s.kind === 'spawner') return f.spawnerUpgrades;
  if (s.kind === 'lodge') return f.lodge.upgrades;
  if (s.kind === 'mine') return f.goldMine.upgrades;
  if (s.kind === 'tower') return f.towerUpgrades;
  return f.keep.upgrades;
}

/** Number of veterancy choices the building has earned but not yet made. */
export function pendingPerks(data: GameData, game: Game, s: Structure): string[] | null {
  if ((s.kind !== 'spawner' && s.kind !== 'tower') || s.perks.length >= s.level - 1) return null;
  const f = data.factions[game.sides[s.side].faction];
  return (s.kind === 'tower' ? f.towers : f.spawners)[s.type].perks[s.perks.length] ?? null;
}

/** Checks a command and prices it without changing anything. */
export function quote(data: GameData, game: Game, side: Side, c: Command): Quote {
  const s = game.sides[side];
  const f = data.factions[s.faction];
  const no = (reason: string, cost = FREE): Quote => ({ ok: false, cost, reason });
  const pay = (cost: Cost): Quote => {
    const price = { gold: cost.gold, crystals: cost.crystals };
    if (s.gold < price.gold) return no('Not enough gold', price);
    if (s.crystals < price.crystals) return no('Not enough crystals', price);
    return { ok: true, cost: price };
  };
  if (game.winner !== null) return no('The match is over');

  switch (c.type) {
    case 'build': {
      if (s.plots[c.plot] !== null) return no('Plot is not free');
      if (c.building === 'lodge' && s.plots.filter((b) => b?.kind === 'lodge').length >= maxLodges(f.lodge)) {
        return no('Gatherer limit reached');
      }
      const def = c.building === 'lodge' ? f.lodge : f.spawners[c.building];
      return def ? pay(buildCost(data, s, 'plot', c.building)) : no('Unknown building');
    }
    case 'mine':
      return s.mines[c.slot] === null ? pay(buildCost(data, s, 'mine', 'mine')) : no('Slot is not free');
    case 'tower': {
      if (s.towers[c.slot] !== null) return no('Slot is not free');
      const wait = towerWait(game, s, c.slot);
      if (wait > 0) return no(`This plot is in ruins for ${Math.ceil(wait)}s`);
      return f.towers[c.tower] ? pay(buildCost(data, s, 'tower', c.tower)) : no('Unknown tower');
    }
    case 'upgrade': {
      const target = structureAt(game, side, c.group, c.index);
      if (!target) return no('Nothing to upgrade');
      const up = upgradesFor(data, game, target)[c.upgrade];
      if (!up) return no('Unknown upgrade');
      const level = target.upgrades[c.upgrade] ?? 0;
      if (level >= up.levels) return no('Fully upgraded');
      return pay({ gold: up.gold[level], crystals: up.crystals[level] });
    }
    case 'research': {
      const b = s.plots[c.plot];
      if (b?.kind !== 'spawner' || !f.research.units[f.spawners[b.type].unit]?.includes(c.track)) return no('Unknown research');
      const level = b.research[c.track] ?? 0;
      const cost = f.research.cost;
      if (level >= cost.gold.length) return no('Fully researched');
      return pay({ gold: cost.gold[level], crystals: cost.crystals[level] });
    }
    case 'target': {
      const target = structureAt(game, side, c.group, c.index);
      return target && (target.kind === 'tower' || target.kind === 'keep') ? { ok: true, cost: FREE } : no('Nothing to aim');
    }
    case 'demolish':
      return structureAt(game, side, c.group, c.index) ? { ok: true, cost: FREE } : no('Nothing to demolish');
    case 'perk': {
      const b = (c.group === 'tower' ? s.towers : s.plots)[c.plot];
      return b && pendingPerks(data, game, b)?.includes(c.perk) ? { ok: true, cost: FREE } : no('Not available');
    }
    case 'stance':
      if (s.stance === c.stance) return no('Already active');
      return game.time >= s.stanceReadyAt ? { ok: true, cost: FREE } : no('Stance is cooling down');
    case 'power': {
      const power = f.powers[c.power];
      if (!power) return no('Unknown power');
      if (s.meter < power.cost) return no('Commander meter too low');
      if (game.time < (s.powerReadyAt[c.power] ?? 0)) return no('Still cooling down');
      if (power.squad && !fits(data, game, side, power.squad)) return no('Army is too large for reinforcements');
      return { ok: true, cost: FREE };
    }
    case 'mercenaries':
      if (game.time < (s.mercenariesReadyAt ?? 0)) return no('Still cooling down');
      if (!fits(data, game, side, f.mercenaries.squad)) return no('Army is too large for mercenaries');
      return pay({ gold: mercenaryPrice(data, s), crystals: 0 });
  }
}

export function applyCommand(data: GameData, game: Game, side: Side, c: Command): boolean {
  const q = quote(data, game, side, c);
  if (!q.ok) return false;
  const s = game.sides[side];
  const f = data.factions[s.faction];
  s.gold -= q.cost.gold;
  s.crystals -= q.cost.crystals;

  const place = (list: (Structure | null)[], index: number, structure: Structure) => {
    structure.spent = { ...q.cost };
    list[index] = structure;
  };

  switch (c.type) {
    case 'build':
      if (c.building === 'lodge') {
        const lodge = createStructure(data, game.nextId++, side, 'lodge', 'lodge', c.plot, f.lodge.hp);
        lodge.timer = data.rules.gatherer.respawn;
        place(s.plots, c.plot, lodge);
      } else {
        const def = f.spawners[c.building];
        place(s.plots, c.plot, createStructure(data, game.nextId++, side, 'spawner', c.building, c.plot, def.hp));
        if (!s.stats.spawnerTypes.includes(c.building)) s.stats.spawnerTypes.push(c.building);
      }
      break;
    case 'mine':
      place(s.mines, c.slot, createStructure(data, game.nextId++, side, 'mine', 'mine', c.slot, 1));
      break;
    case 'tower':
      place(s.towers, c.slot, createStructure(data, game.nextId++, side, 'tower', c.tower, c.slot, f.towers[c.tower].hp));
      break;
    case 'upgrade': {
      const target = structureAt(game, side, c.group, c.index)!;
      target.upgrades[c.upgrade] = (target.upgrades[c.upgrade] ?? 0) + 1;
      target.spent.gold += q.cost.gold;
      target.spent.crystals += q.cost.crystals;
      const max = structureMaxHp(data, game, target);
      target.hp += max - target.maxHp;
      target.maxHp = max;
      break;
    }
    case 'research': {
      const b = s.plots[c.plot]!;
      b.research[c.track] = (b.research[c.track] ?? 0) + 1;
      b.spent.gold += q.cost.gold;
      b.spent.crystals += q.cost.crystals;
      refreshTrained(data, game, b);
      break;
    }
    case 'target':
      structureAt(game, side, c.group, c.index)!.focus = c.focus;
      break;
    case 'demolish': {
      const target = structureAt(game, side, c.group, c.index)!;
      const back = data.rules.demolishRefund * (target.hp / target.maxHp);
      s.gold += target.spent.gold * back;
      s.crystals += target.spent.crystals * back;
      (c.group === 'plot' ? s.plots : c.group === 'mine' ? s.mines : s.towers)[c.index] = null;
      if (c.group === 'tower' && game.time - target.attackedAt < UNDER_FIRE) (s.towerReadyAt ??= [])[c.index] = game.time + data.rules.towerRebuild;
      if (target.kind === 'lodge') game.units = game.units.filter((u) => u.home !== target.id);
      break;
    }
    case 'perk': {
      const b = (c.group === 'tower' ? s.towers : s.plots)[c.plot]!;
      b.perks.push(c.perk);
      refreshTrained(data, game, b);
      break;
    }
    case 'stance':
      s.stance = c.stance;
      s.stanceReadyAt = game.time + data.rules.stance.cooldown;
      break;
    case 'mercenaries':
      s.hired = (s.hired ?? 0) + 1;
      s.mercenariesReadyAt = game.time + f.mercenaries.cooldown;
      reinforce(data, game, side, f.mercenaries.squad, true);
      break;
    case 'power': {
      const power = f.powers[c.power];
      s.meter -= power.cost;
      s.powerReadyAt[c.power] = game.time + power.cooldown;
      if (power.squad) {
        reinforce(data, game, side, power.squad, power.elite ?? false);
        break;
      }
      const field = data.rules.field;
      const x = Math.max(field.keepX, Math.min(field.width - field.keepX, c.x));
      const y = Math.max(0, Math.min(field.depth, c.y));
      const start = game.time + (power.delay ?? 0);
      game.zones.push({
        id: game.nextId++, kind: power.kind, side, x, y,
        radius: power.radius, amount: power.amount, start, end: start + (power.duration ?? 0),
      });
      game.events.push({ type: 'power', side, x, y, kind: power.kind, radius: power.radius });
      break;
    }
  }
  return true;
}

/** A squad that appears in front of the keep. */
function reinforce(data: GameData, game: Game, side: Side, squad: Record<string, number>, elite: boolean) {
  const s = game.sides[side];
  const dir = direction(side);
  const x = sideX(data, side, data.rules.field.keepX + 40);
  const types = Object.entries(squad).flatMap(([type, n]) => Array<string>(n).fill(type));
  types.forEach((type, i) => {
    const f = data.factions[s.faction];
    const def = f.units[type];
    // An elite squad arrives promoted, with every research track at its highest level.
    const research = Object.fromEntries((elite ? (f.research.units[type] ?? []) : []).map((track) => [track, f.research.cost.gold.length]));
    const { hp } = unitStats(data, s, { type, level: 1, perks: [], promoted: elite, research });
    game.units.push({
      id: game.nextId++, side, type, hp, maxHp: hp, radius: def.radius ?? 4,
      x: x - dir * Math.floor(i / 5) * 9, y: 20 + (i % 5) * 15,
      home: 0, level: 1, perks: [], promoted: elite, research,
      cooldown: 0, healCooldown: 0, leapCooldown: 0, targetId: 0,
      slowUntil: 0, slowFactor: 0, burnUntil: 0, burnDps: 0, burnHome: 0,
      attackedAt: -99, struckAt: -99, moving: false, facing: dir,
    });
  });
  game.events.push({ type: 'power', side, x, y: data.rules.field.depth / 2, kind: 'reinforce', radius: 45 });
}

/** Gives living units the level and perks of the building that trained them. */
export function refreshTrained(data: GameData, game: Game, b: Structure) {
  for (const u of game.units) {
    if (u.home !== b.id) continue;
    u.level = b.level;
    u.perks = [...b.perks];
    u.research = { ...b.research };
    const hp = unitStats(data, game.sides[u.side as Side], u).hp;
    u.hp += hp - u.maxHp;
    u.maxHp = hp;
  }
}
