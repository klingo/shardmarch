import { type MatchLog, record, replay } from '../src/replay';
import { HORDE } from '../src/sim/types';
import { unitCounters } from '../src/sim/duel';
import { describe, expect, it } from 'vitest';
import { createBrain, runMatch } from '../src/ai';
import { buildGameData } from '../src/data/build';
import { loadGameData, loadRawData } from '../src/data/node';
import { applyCommand, pendingPerks, quote } from '../src/sim/commands';
import { createGame } from '../src/sim/create';
import { claimGoal } from '../src/sim/invasion';
import { depositPosition, slotPosition } from '../src/sim/layout';
import { defenseStats, unitStats } from '../src/sim/stats';
import { step } from '../src/sim/step';
import type { Game, Side, Unit } from '../src/sim/types';

const data = loadGameData();

function rich(seed = 1): Game {
  const game = createGame(data, { seed });
  for (const s of game.sides) {
    s.gold = 100000;
    s.crystals = 100000;
  }
  return game;
}

const run = (game: Game, seconds: number) => {
  for (let i = 0; i < seconds * data.rules.tickRate; i++) step(data, game);
};

function addUnit(game: Game, side: Side, type: string, x: number, y = 50): Unit {
  const stats = unitStats(data, game.sides[side], { type, level: 1, perks: [], promoted: false });
  const unit: Unit = {
    id: game.nextId++, side, type, x, y,
    hp: stats.hp, maxHp: stats.hp, radius: stats.def.radius ?? 4,
    home: 0, level: 1, perks: [], promoted: false,
    cooldown: 0, healCooldown: 0, leapCooldown: 0, targetId: 0,
    slowUntil: 0, slowFactor: 0, burnUntil: 0, burnDps: 0, burnHome: 0,
    attackedAt: -99, struckAt: -99, moving: false, facing: side === 0 ? 1 : -1,
  };
  game.units.push(unit);
  return unit;
}

describe('game data', () => {
  it('rejects a missing value with a readable message', () => {
    const raw = loadRawData();
    delete (raw.factions.kingdom.units as any).archer.hp;
    expect(() => buildGameData(raw)).toThrow(/units\.archer\.hp/);
  });

  it('accepts a second faction with its own units', () => {
    const raw = loadRawData();
    const copy = structuredClone(raw.factions.kingdom) as any;
    copy.faction.id = 'test';
    copy.units.footman.hp = 500;
    raw.factions.test = copy;
    const two = buildGameData(raw);
    const game = createGame(two, { factions: ['kingdom', 'test'] });
    for (const side of [0, 1] as Side[]) applyCommand(two, game, side, { type: 'build', plot: 0, building: 'barracks' });
    for (let i = 0; i < 600; i++) step(two, game);
    const hp = (side: Side) => game.units.find((u) => u.side === side)!.maxHp;
    expect(hp(0)).toBe(data.factions.kingdom.units.footman.hp);
    expect(hp(1)).toBe(500);
  });
});

describe('commands', () => {
  it('charges gold and refuses what cannot be paid', () => {
    const game = createGame(data);
    expect(applyCommand(data, game, 0, { type: 'build', plot: 0, building: 'barracks' })).toBe(true);
    expect(game.sides[0].gold).toBe(data.rules.start.gold - 110);
    game.sides[0].gold = 10;
    expect(quote(data, game, 0, { type: 'mine', slot: 0 }).reason).toBe('Not enough gold');
  });

  it('allows the same building on every plot, and lodges use up plots', () => {
    const game = rich();
    for (let plot = 0; plot < 10; plot++) expect(applyCommand(data, game, 0, { type: 'build', plot, building: 'aviary' })).toBe(true);
    expect(applyCommand(data, game, 0, { type: 'build', plot: 0, building: 'lodge' })).toBe(false);
    expect(applyCommand(data, game, 0, { type: 'demolish', group: 'plot', index: 3 })).toBe(true);
    expect(applyCommand(data, game, 0, { type: 'build', plot: 3, building: 'lodge' })).toBe(true);
  });

  it('limits lodges to what twelve gatherers need', () => {
    const game = rich();
    expect(applyCommand(data, game, 0, { type: 'build', plot: 0, building: 'lodge' })).toBe(true);
    expect(applyCommand(data, game, 0, { type: 'build', plot: 1, building: 'lodge' })).toBe(true);
    expect(quote(data, game, 0, { type: 'build', plot: 2, building: 'lodge' }).reason).toBe('Gatherer limit reached');
  });

  it('research strengthens living units', () => {
    const game = rich();
    applyCommand(data, game, 0, { type: 'build', plot: 0, building: 'barracks' });
    const unit = addUnit(game, 0, 'footman', 600);
    unit.home = game.sides[0].plots[0]!.id;
    applyCommand(data, game, 0, { type: 'research', plot: 0, track: 'hp' });
    const { footman } = data.factions.kingdom.units;
    expect(unit.maxHp).toBeCloseTo(footman.hp * (1 + data.factions.kingdom.research.tracks.hp.value));
    expect(unit.hp).toBeCloseTo(unit.maxHp);
  });
});

describe('layout', () => {
  it('keeps mines behind the keep and home crystals in reach of fully upgraded towers only', () => {
    const game = rich();
    applyCommand(data, game, 0, { type: 'tower', slot: 0, tower: 'arrow' });
    const spot = depositPosition(data, 0, 'home');
    const gapTo = () => Math.hypot(spot.x - game.sides[0].towers[0]!.x, spot.y - game.sides[0].towers[0]!.y);
    expect(gapTo()).toBeGreaterThan(defenseStats(data, game, game.sides[0].towers[0]!).range + 8);
    for (let i = 0; i < 3; i++) applyCommand(data, game, 0, { type: 'upgrade', group: 'tower', index: 0, upgrade: 'range' });
    const tower = game.sides[0].towers[0]!;
    const reach = defenseStats(data, game, tower).range + 8;
    expect(gapTo()).toBeLessThanOrEqual(reach);
    expect(slotPosition(data, 0, 'mine', 0).x).toBeLessThan(data.rules.field.keepX);
    expect(slotPosition(data, 1, 'mine', 0).x).toBeGreaterThan(data.rules.field.width - data.rules.field.keepX);
  });
});

describe('gatherers', () => {
  it('fill the home crystals, then the centre, then the enemy side', () => {
    const game = rich();
    for (const plot of [0, 1]) {
      applyCommand(data, game, 0, { type: 'build', plot, building: 'lodge' });
      for (let i = 0; i < 3; i++) applyCommand(data, game, 0, { type: 'upgrade', group: 'plot', index: plot, upgrade: 'count' });
    }
    run(game, 40);
    const at = (deposit: string) => game.units.filter((u) => u.gather?.deposit === deposit).length;
    expect([at('home'), at('rich'), at('enemy')]).toEqual([3, 6, 3]);
  });
});

describe('base layout', () => {
  it('lets every tower reach an attacker standing at the keep', () => {
    const game = rich();
    const towers = Object.keys(data.factions.kingdom.towers);
    for (let slot = 0; slot < 4; slot++) {
      for (const tower of towers) {
        game.sides[0].towers[slot] = null;
        applyCommand(data, game, 0, { type: 'tower', slot, tower });
        const t = game.sides[0].towers[slot]!;
        const distance = Math.hypot(t.x - (data.rules.field.keepX + 34), t.y - data.rules.field.depth / 2);
        expect(distance - 8).toBeLessThanOrEqual(defenseStats(data, game, t).range);
      }
    }
  });
});

describe('invasion', () => {
  const begin = () => {
    const game = createGame(data, { seed: 3 });
    game.time = data.invasion.start;
    step(data, game);
    return game;
  };
  const monsters = (game: Game) => game.units.filter((u) => u.side === 2);
  const middle = data.rules.field.width / 2;

  it('nests in the middle and stays there', () => {
    const game = begin();
    run(game, 20);
    expect(monsters(game).length).toBeGreaterThan(0);
    for (const u of monsters(game)) expect(Math.abs(u.x - middle)).toBeLessThan(60);
  });

  it('cannot be shot safely from out of its reach', () => {
    const game = begin();
    const archer = addUnit(game, 0, 'archer', middle - 210);
    archer.perks = ['eagleEye'];
    archer.research = { range: 3 };
    archer.level = 3;
    archer.hp = archer.maxHp = 5000;
    run(game, 15);
    expect(archer.hp).toBeLessThan(5000);
  });

  it('sends the next wave only once most of the last one is dead', () => {
    const game = begin();
    game.time += data.invasion.interval * 2;
    step(data, game);
    expect(game.wave).toBe(1);
    for (const u of monsters(game).slice(0, Math.ceil(game.waveSize * 0.7))) u.hp = 0;
    run(game, 1);
    expect(game.wave).toBe(2);
  });

  it('gives claim points for kills by units, not by towers', () => {
    const game = begin();
    game.sides[0].gold = 2000;
    applyCommand(data, game, 0, { type: 'tower', slot: 1, tower: 'arrow' });
    const tower = game.sides[0].towers[1]!;
    const stray = monsters(game)[0];
    stray.x = tower.x + 30;
    stray.y = tower.y;
    stray.hp = 1;
    run(game, 2);
    expect(stray.hp).toBeLessThanOrEqual(0);
    expect(game.claimPoints[0]).toBe(0);
    const prey = monsters(game)[0];
    prey.hp = 1;
    addUnit(game, 0, 'footman', prey.x - 8, prey.y);
    run(game, 2);
    expect(game.claimPoints[0]).toBeGreaterThan(0);
  });

  it('hands the monsters to the side that fills its bar, for a limited time', () => {
    const game = begin();
    game.claimPoints = [data.invasion.goal, 40];
    step(data, game);
    expect(game.claim).toMatchObject({ side: 0, stage: 1 });
    run(game, 20);
    expect(monsters(game).some((u) => u.x > middle + 100)).toBe(true);
    game.time = game.claim!.until!;
    step(data, game);
    expect(game.claim).toBeNull();
    expect(game.claimPoints).toEqual([0, 40]);
  });

  it('keeps reinforcing a claimed horde and asks more for the next claim', () => {
    const game = begin();
    game.claimPoints = [data.invasion.goal, 0];
    step(data, game);
    expect(claimGoal(data, game)).toBe(data.invasion.goal * data.invasion.goalGrowth);
    const waves = game.wave;
    run(game, data.invasion.interval + 1);
    expect(game.wave).toBe(waves + 1);
  });

  it('keeps the claim for good on the third stage', () => {
    const game = begin();
    game.claims = 2;
    game.claimPoints = [0, data.invasion.goal * data.invasion.goalGrowth ** 2];
    step(data, game);
    expect(game.claim).toMatchObject({ side: 1, stage: 3, until: null });
    while (game.winner === null) step(data, game);
    expect(game.winner).toBe(1);
  });

  it('locks the far crystals to whoever does not command the monsters', () => {
    const game = rich();
    for (const plot of [0, 1, 2, 3]) applyCommand(data, game, 0, { type: 'build', plot, building: 'lodge' });
    game.time = data.invasion.start;
    run(game, 40);
    const gatherers = game.units.filter((u) => u.gather);
    expect(gatherers.some((u) => u.gather!.phase === 'wait')).toBe(true);
    for (const u of gatherers) {
      if (u.gather!.phase !== 'wait') expect(u.gather!.deposit).toBe('home');
      expect(u.x).toBeLessThan(middle);
    }
  });
});

describe('unit counters', () => {
  it('finds that ground melee cannot beat flyers', () => {
    const counters = unitCounters(data, 'kingdom');
    expect(counters.gryphon.beats).toContain('footman');
    expect(counters.footman.losesTo).toContain('gryphon');
  });
});

describe('commander powers', () => {
  it('fills the meter for the side that loses a unit, but not to a power', () => {
    const game = createGame(data, { seed: 5 });
    addUnit(game, 0, 'footman', 700);
    addUnit(game, 0, 'footman', 900);
    game.units[0].hp = 0;
    step(data, game);
    expect(game.sides[0].meter).toBeGreaterThan(0);
    expect(game.sides[1].meter).toBe(0);

    game.sides[1].meter = 100;
    const before = game.sides[0].meter;
    game.units[0].hp = 1;
    applyCommand(data, game, 1, { type: 'power', power: 'meteor', x: game.units[0].x, y: game.units[0].y });
    run(game, 2);
    expect(game.units.length).toBe(0);
    expect(game.sides[0].meter).toBe(before);
  });

  it('makes a power wait before it can be used again', () => {
    const game = createGame(data, { seed: 5 });
    game.sides[0].meter = 500;
    const cast = { type: 'power', power: 'meteor', x: 700, y: 50 } as const;
    expect(applyCommand(data, game, 0, cast)).toBe(true);
    expect(quote(data, game, 0, cast).reason).toBe('Still cooling down');
  });

  it('refuses reinforcements that would pass the unit cap', () => {
    const game = createGame(data, { seed: 5 });
    game.sides[0].meter = 500;
    const call = { type: 'power', power: 'reinforce', x: 0, y: 0 } as const;
    const squad = Object.values(data.factions.kingdom.powers.reinforce.squad!).reduce((a, b) => a + b, 0);
    for (let i = 0; i < data.rules.unitCap - squad + 1; i++) addUnit(game, 0, 'footman', 300);
    expect(quote(data, game, 0, call).ok).toBe(false);
    game.units.pop();
    expect(applyCommand(data, game, 0, call)).toBe(true);
    expect(game.units.length).toBe(data.rules.unitCap);
  });
});

describe('combat', () => {
  it('applies the attack and armor table', () => {
    const damage = (attacker: string, victim: string) => {
      const game = createGame(data);
      addUnit(game, 0, attacker, 800);
      const target = addUnit(game, 1, victim, 806);
      target.cooldown = target.healCooldown = 99;
      step(data, game);
      run(game, 0.3);
      return target.maxHp - target.hp;
    };
    expect(damage('footman', 'cleric')).toBeCloseTo(data.factions.kingdom.units.footman.attack * 1.25);
    expect(damage('footman', 'golem')).toBeCloseTo(data.factions.kingdom.units.footman.attack * 0.5);
  });

  it('only lets units that can reach the air attack flyers', () => {
    const game = createGame(data);
    const gryphon = addUnit(game, 1, 'gryphon', 806);
    addUnit(game, 0, 'footman', 800);
    gryphon.cooldown = 99;
    run(game, 3);
    expect(gryphon.hp).toBe(gryphon.maxHp);
  });

  it('reflects melee damage from a thornwall', () => {
    const game = rich();
    applyCommand(data, game, 1, { type: 'tower', slot: 1, tower: 'arrow' });
    applyCommand(data, game, 1, { type: 'upgrade', group: 'tower', index: 1, upgrade: 'thorns' });
    const tower = game.sides[1].towers[1]!;
    tower.cooldown = 999;
    const attacker = addUnit(game, 0, 'footman', tower.x - 14, tower.y);
    step(data, game);
    expect(attacker.hp).toBeCloseTo(attacker.maxHp - data.factions.kingdom.units.footman.attack * 0.5 * data.factions.kingdom.towerUpgrades.thorns.value);
  });

  it('lets the keep defend itself', () => {
    const game = createGame(data);
    const unit = addUnit(game, 1, 'footman', data.rules.field.keepX + 70);
    run(game, 2);
    expect(unit.hp).toBeLessThan(unit.maxHp);
  });

  it('never lets attackers reach the gold mines', () => {
    const game = rich();
    applyCommand(data, game, 0, { type: 'mine', slot: 0 });
    const golem = addUnit(game, 1, 'golem', data.rules.field.keepX + 30);
    golem.hp = golem.maxHp = 100000;
    game.sides[0].keep.hp = game.sides[0].keep.maxHp = 100000;
    run(game, 30);
    expect(golem.x).toBeGreaterThanOrEqual(data.rules.field.keepX);
    expect(game.sides[0].mines[0]).not.toBeNull();
  });

  it('ends the match when a keep falls', () => {
    const game = createGame(data);
    game.sides[1].keep.hp = 1;
    addUnit(game, 0, 'footman', data.rules.field.width - data.rules.field.keepX - 30);
    run(game, 3);
    expect(game.winner).toBe(0);
  });
});

describe('economy and progression', () => {
  it('pays mine income', () => {
    const game = rich();
    const before = game.sides[0].gold;
    applyCommand(data, game, 0, { type: 'mine', slot: 0 });
    const paid = before - game.sides[0].gold;
    run(game, 10);
    expect(game.sides[0].gold - before + paid).toBeCloseTo(10 * (data.rules.keepIncome + data.factions.kingdom.goldMine.income), 0);
  });

  it('brings crystals home with gatherers, faster with speed upgrades', () => {
    const haul = (speed: number) => {
      const game = rich();
      game.sides[0].crystals = 1000;
      applyCommand(data, game, 0, { type: 'build', plot: 0, building: 'lodge' });
      for (let i = 0; i < speed; i++) applyCommand(data, game, 0, { type: 'upgrade', group: 'plot', index: 0, upgrade: 'speed' });
      run(game, 200);
      return game.sides[0].stats.crystalsEarned;
    };
    expect(haul(0)).toBeGreaterThan(50);
    expect(haul(3)).toBeGreaterThan(haul(0));
  });

  it('offers a veterancy choice and applies it to living units', () => {
    const game = rich();
    applyCommand(data, game, 0, { type: 'build', plot: 0, building: 'barracks' });
    run(game, 30);
    const barracks = game.sides[0].plots[0]!;
    const unit = game.units[0];
    barracks.xp = data.rules.veterancy.levels[0] + 1;
    step(data, game);
    expect(pendingPerks(data, game, barracks)).toEqual(['veterans', 'sharpened']);
    const before = unit.maxHp;
    applyCommand(data, game, 0, { type: 'perk', plot: 0, perk: 'veterans' });
    expect(unit.maxHp).toBeGreaterThan(before * 1.25);
  });
});

describe('matches', () => {
  it('replays identically from the same seed', () => {
    const play = () => {
      const game = createGame(data, { seed: 7 });
      runMatch(data, game, [createBrain(data, 'normal', 1), createBrain(data, 'easy', 2)]);
      return { time: game.time, winner: game.winner, stats: game.sides.map((s) => s.stats) };
    };
    expect(play()).toEqual(play());
  });
});

describe('holding and research', () => {
  it('brings units home without fighting on the way', () => {
    const game = createGame(data, { seed: 2 });
    const mine = addUnit(game, 0, 'archer', 900);
    const foe = addUnit(game, 1, 'gatherer', 940);
    game.sides[0].stance = 'hold';
    run(game, 3);
    expect(mine.x).toBeLessThan(900);
    expect(foe.hp).toBe(foe.maxHp);
  });

  it('applies research only to units from that building', () => {
    const game = createGame(data, { seed: 2 });
    game.sides[0].gold = 2000;
    for (const plot of [0, 1]) applyCommand(data, game, 0, { type: 'build', plot, building: 'barracks' });
    applyCommand(data, game, 0, { type: 'research', plot: 0, track: 'hp' });
    run(game, data.factions.kingdom.spawners.barracks.spawnInterval + 1);
    const [a, b] = [0, 1].map((plot) => game.units.find((u) => u.home === game.sides[0].plots[plot]!.id && !u.promoted)!);
    expect(a.maxHp).toBeGreaterThan(b.maxHp);
  });
});

describe('threatened crystals', () => {
  it('keep gatherers at home until the enemy has gone', () => {
    const game = createGame(data, { seed: 1 });
    Object.assign(game.sides[0], { gold: 1000 });
    applyCommand(data, game, 0, { type: 'build', plot: 0, building: 'lodge' });
    const spot = depositPosition(data, 0, 'home');
    const foe = addUnit(game, 1, 'shieldbearer', spot.x + 20);
    foe.frozenUntil = 1e9;
    run(game, 40);
    const gatherers = game.units.filter((u) => u.gather);
    expect(gatherers.map((u) => u.gather!.phase)).toEqual(['wait', 'wait', 'wait']);
    expect(game.sides[0].stats.losses).toBe(0);
    foe.hp = 0;
    run(game, 40);
    expect(game.sides[0].stats.crystalsEarned).toBeGreaterThan(0);
  });
});

describe('shard colossus', () => {
  const buy = () => {
    const game = createGame(data, { seed: 1 });
    game.sides[0].gold = 4000;
    applyCommand(data, game, 0, { type: 'upgrade', group: 'keep', index: 0, upgrade: 'colossus' });
    return game;
  };
  const giant = (game: Game) => game.units.find((u) => u.type === 'colossus');

  it('sleeps until the base is broken into', () => {
    const game = buy();
    run(game, 5);
    expect(giant(game)).toBeUndefined();
    game.sides[0].breached = true;
    run(game, 1);
    expect(giant(game)).toBeDefined();
  });

  it('wakes once, stays on its half and crumbles', () => {
    const game = buy();
    game.sides[0].keep.hp = game.sides[0].keep.maxHp * 0.5;
    run(game, 40);
    expect(giant(game)!.x).toBeLessThanOrEqual(data.rules.field.width / 2);
    run(game, 10);
    expect(giant(game)).toBeUndefined();
    run(game, 10);
    expect(giant(game)).toBeUndefined();
    expect(applyCommand(data, game, 0, { type: 'upgrade', group: 'keep', index: 0, upgrade: 'colossus' })).toBe(false);
  });
});

describe('healing report', () => {
  it('counts self-repair', () => {
    const game = createGame(data, { seed: 1 });
    const golem = addUnit(game, 0, 'golem', 600);
    golem.research = { regen: 3 };
    golem.hp -= 100;
    run(game, 3);
    expect(golem.hp).toBeGreaterThan(golem.maxHp - 100);
    expect(game.sides[0].stats.unitHealing.golem).toBeGreaterThan(0);
  });
});

describe('clerics', () => {
  it('cannot pile their healing onto one ally', () => {
    const game = createGame(data, { seed: 1 });
    const golem = addUnit(game, 0, 'golem', 600);
    golem.hp -= 500;
    for (let i = 0; i < 6; i++) addUnit(game, 0, 'cleric', 590);
    run(game, 0.5);
    expect(game.sides[0].stats.unitHealing.cleric).toBeCloseTo(data.factions.kingdom.units.cleric.abilities!.heal!.amount);
  });

  it('are limited in number', () => {
    const game = createGame(data, { seed: 1 });
    game.sides[0].gold = 10000;
    applyCommand(data, game, 0, { type: 'build', plot: 0, building: 'chapel' });
    for (let i = 0; i < data.factions.kingdom.units.cleric.limit!; i++) addUnit(game, 0, 'cleric', 200);
    run(game, 30);
    expect(game.units.filter((u) => u.type === 'cleric')).toHaveLength(data.factions.kingdom.units.cleric.limit!);
  });
});

describe('playtest fixes', () => {
  const faction = data.factions.kingdom;

  it('lets Meteor kill the toughest Cleric', () => {
    const { veterancy, promoted } = data.rules;
    const toughest = faction.units.cleric.hp * (1 + 3 * faction.research.tracks.hp.value) * (1 + 2 * veterancy.hpPerLevel) * promoted.hp;
    expect(faction.powers.meteor.amount).toBeGreaterThanOrEqual(toughest);
  });

  it('sends ranged units behind the towers on Defend', () => {
    const game = createGame(data, { seed: 1 });
    const archer = addUnit(game, 0, 'archer', 600);
    applyCommand(data, game, 0, { type: 'stance', stance: 'hold' });
    run(game, 20);
    expect(archer.x).toBeLessThan(Math.min(...data.rules.field.towers.map(([x]) => x)));
  });

  it('keeps monsters where their claim ended only if there is someone to fight', () => {
    const game = createGame(data, { seed: 1 });
    game.time = data.invasion.start;
    run(game, 0.1);
    const [fighting, idle] = game.units.filter((u) => u.side === HORDE);
    game.claim = { side: 0, stage: 1, until: game.time };
    fighting.x = 1100;
    idle.x = 400;
    addUnit(game, 1, 'golem', 1120).y = fighting.y;
    run(game, 3);
    expect(game.claim).toBeNull();
    expect(Math.abs(fighting.x - 1100)).toBeLessThan(30);
    expect(idle.x).toBeGreaterThan(430);
  });
});

describe('final contest', () => {
  it('sends wild monsters to both keeps once two claims are over', () => {
    const game = createGame(data, { seed: 1 });
    game.time = data.invasion.start;
    run(game, 0.1);
    game.claims = data.invasion.durations.length - 1;
    game.claim = { side: 0, stage: game.claims, until: game.time };
    run(game, 12);
    const monsters = game.units.filter((u) => u.side === HORDE);
    const middle = data.rules.field.width / 2;
    expect(monsters.some((u) => u.x < middle - 150)).toBe(true);
    expect(monsters.some((u) => u.x > middle + 150)).toBe(true);
  });
});

describe('monster waves', () => {
  const start = () => {
    const game = createGame(data, { seed: 1 });
    game.time = data.invasion.start;
    run(game, 0.1);
    return game;
  };
  const monsters = (game: Game) => game.units.filter((u) => u.side === HORDE);

  it('start small, and only grow once beaten', () => {
    const game = start();
    expect(monsters(game)).toHaveLength(data.invasion.count.base);
    monsters(game).slice(1).forEach((u) => (u.hp = 0));
    run(game, 40);
    expect(game.level).toBe(data.invasion.startLevel);
    monsters(game).forEach((u) => (u.hp = 0));
    run(game, 0.2);
    expect(game.level).toBe(data.invasion.startLevel + 1);
    expect(monsters(game)).toHaveLength(data.invasion.count.base + data.invasion.count.perWave);
  });

  it('march on the keeps when nobody claims them', () => {
    const game = start();
    run(game, data.invasion.marchAfter - 5);
    expect(game.marching).toBe(false);
    run(game, 10);
    expect(game.marching).toBe(true);
    expect(monsters(game).every((u) => u.march !== undefined)).toBe(true);
  });

  it('are weaker on Easy', () => {
    const hp = (difficulty: string) => {
      const game = createGame(data, { seed: 1, difficulty });
      game.time = data.invasion.start;
      run(game, 0.1);
      return monsters(game)[0].maxHp;
    };
    expect(hp('easy')).toBeCloseTo(hp('hard') * data.invasion.strength.easy);
  });
});

describe('mercenaries', () => {
  it('cost gold, more each time, and arrive as a squad', () => {
    const game = createGame(data, { seed: 1 });
    const { gold, priceGrowth, cooldown, squad } = data.factions.kingdom.mercenaries;
    game.sides[0].gold = 10000;
    expect(applyCommand(data, game, 0, { type: 'mercenaries' })).toBe(true);
    expect(game.sides[0].gold).toBe(10000 - gold);
    expect(game.units).toHaveLength(Object.values(squad).reduce((a, b) => a + b, 0));
    expect(applyCommand(data, game, 0, { type: 'mercenaries' })).toBe(false);
    game.time = cooldown;
    expect(applyCommand(data, game, 0, { type: 'mercenaries' })).toBe(true);
    expect(game.sides[0].gold).toBe(10000 - gold - gold * priceGrowth);
  });
});

describe('duplicate buildings', () => {
  it('cost half as much again each, and less once one is gone', () => {
    const game = createGame(data, { seed: 1 });
    game.sides[0].gold = 10000;
    const price = () => quote(data, game, 0, { type: 'build', plot: 5, building: 'barracks' }).cost.gold;
    expect(price()).toBe(110);
    applyCommand(data, game, 0, { type: 'build', plot: 0, building: 'barracks' });
    applyCommand(data, game, 0, { type: 'build', plot: 1, building: 'barracks' });
    expect(price()).toBe(248);
    applyCommand(data, game, 0, { type: 'demolish', group: 'plot', index: 1 });
    expect(price()).toBe(165);
  });
});

describe('repairman', () => {
  const hire = () => {
    const game = createGame(data, { seed: 1 });
    Object.assign(game.sides[0], { gold: 10000, crystals: 500 });
    applyCommand(data, game, 0, { type: 'build', plot: 0, building: 'barracks' });
    applyCommand(data, game, 0, { type: 'upgrade', group: 'keep', index: 0, upgrade: 'repair' });
    return game;
  };

  it('mends the keep before the other buildings', () => {
    const game = hire();
    const { keep, plots } = game.sides[0];
    keep.hp -= 80;
    plots[0]!.hp -= 80;
    run(game, 6);
    expect(keep.hp).toBeGreaterThan(keep.maxHp - 80);
    expect(plots[0]!.hp).toBe(plots[0]!.maxHp - 80);
    run(game, 25);
    expect(plots[0]!.hp).toBe(plots[0]!.maxHp);
  });

  it('flees when hit, and is replaced if killed', () => {
    const game = hire();
    run(game, 1);
    const man = () => game.units.find((u) => u.mend);
    game.sides[0].keep.hp -= 1000;
    run(game, 4);
    const working = man()!.x;
    man()!.struckAt = game.time;
    run(game, 2);
    expect(man()!.x).toBeLessThan(working);
    man()!.hp = 0;
    run(game, 1);
    expect(man()).toBeUndefined();
    run(game, data.rules.repairmanRespawn);
    expect(man()).toBeDefined();
  });
});

describe('match log', () => {
  it('rebuilds a match exactly from its commands', () => {
    const log: MatchLog = { build: 'test', difficulty: 'hard', seed: 7, faction: 'kingdom', invasionStart: data.invasion.start, hardEnd: data.rules.pacing.hardEnd, ticks: 0, commands: [] };
    const game = createGame(data, { seed: log.seed });
    const brains = [createBrain(data, 'hard', 1), createBrain(data, 'normal', 2)];
    const next = [0, 0];
    while (game.tick < 20 * 240) {
      for (const side of [0, 1] as const) {
        if (game.time < next[side]) continue;
        next[side] = game.time + brains[side].interval;
        brains[side].think(data, game, side, (c) => record(log, data, game, side, c));
      }
      step(data, game);
    }
    log.ticks = game.tick;
    const again = replay(data, JSON.parse(JSON.stringify(log)));
    expect(again.units).toEqual(game.units);
    expect(again.sides[0].gold).toBe(game.sides[0].gold);
  });
});

describe('frost nova', () => {
  it('stops enemies from moving and attacking', () => {
    const game = createGame(data, { seed: 2 });
    game.sides[0].meter = 500;
    const mine = addUnit(game, 0, 'footman', 600);
    const foe = addUnit(game, 1, 'footman', 610);
    applyCommand(data, game, 0, { type: 'power', power: 'frost', x: 610, y: 50 });
    run(game, 3);
    expect(foe.x).toBe(610);
    expect(mine.hp).toBe(mine.maxHp);
    expect(foe.hp).toBeLessThan(foe.maxHp);
  });
});

describe('tower experience, reports and overrides', () => {
  it('levels a tower up and lets it take a perk', () => {
    const game = createGame(data, { seed: 2 });
    game.sides[0].gold = 2000;
    applyCommand(data, game, 0, { type: 'tower', slot: 0, tower: 'arrow' });
    const tower = game.sides[0].towers[0]!;
    tower.xp = data.rules.veterancy.towerLevels[0];
    step(data, game);
    expect(tower.level).toBe(2);
    expect(applyCommand(data, game, 0, { type: 'perk', group: 'tower', plot: 0, perk: 'fireArrows' })).toBe(true);
    const foe = addUnit(game, 1, 'golem', tower.x + 60, tower.y);
    run(game, 3);
    expect(foe.burnBy?.type).toBe('arrow');
    expect(tower.xp).toBeGreaterThan(data.rules.veterancy.towerLevels[0]);
    expect(game.sides[0].stats.unitDamage.arrow).toBeGreaterThan(0);
  });

  it('counts only health that was actually restored', () => {
    const game = createGame(data, { seed: 2 });
    const cleric = addUnit(game, 0, 'cleric', 600);
    const hurt = addUnit(game, 0, 'footman', 610);
    hurt.hp -= 5;
    run(game, 3);
    expect(game.sides[0].stats.unitHealing[cleric.type]).toBeCloseTo(5);
  });

  it('ignores prototype keys in override files', () => {
    loadGameData(JSON.parse('{"__proto__": {"polluted": 1}, "rules": {"constructor": {"prototype": {"polluted": 1}}}}'));
    expect(({} as { polluted?: number }).polluted).toBeUndefined();
  });
});

describe('tower targeting and reinforcements', () => {
  it('shoots whichever enemy the tower is told to', () => {
    const shot = (focus: 'closest' | 'furthest' | 'mostHp' | 'rangedFirst') => {
      const game = createGame(data, { seed: 2 });
      game.sides[0].gold = 2000;
      applyCommand(data, game, 0, { type: 'tower', slot: 0, tower: 'arrow' });
      applyCommand(data, game, 0, { type: 'target', group: 'tower', index: 0, focus });
      const tower = game.sides[0].towers[0]!;
      const near = addUnit(game, 1, 'footman', tower.x + 40, tower.y);
      const far = addUnit(game, 1, 'golem', tower.x + 120, tower.y);
      step(data, game);
      const target = game.projectiles.find((p) => p.hit.attackerId === tower.id)!.hit.targetId;
      return target === near.id ? 'near' : target === far.id ? 'far' : 'other';
    };
    expect([shot('closest'), shot('furthest'), shot('mostHp'), shot('rangedFirst')]).toEqual(['near', 'far', 'far', 'near']);
  });

  it('calls a promoted, fully researched squad', () => {
    const game = createGame(data, { seed: 2 });
    game.sides[0].meter = 500;
    expect(applyCommand(data, game, 0, { type: 'power', power: 'reinforce', x: 0, y: 0 })).toBe(true);
    const count = (type: string) => game.units.filter((u) => u.type === type && u.promoted).length;
    expect([count('footman'), count('shieldbearer'), count('archer')]).toEqual([4, 4, 8]);
    expect(Object.values(game.units[0].research!).every((level) => level === data.factions.kingdom.research.cost.gold.length)).toBe(true);
  });
});

describe('healers and the keep crystal', () => {
  it('never lets a Cleric deal damage', () => {
    const game = createGame(data, { seed: 2 });
    const cleric = addUnit(game, 0, 'cleric', 700);
    const foe = addUnit(game, 1, 'gatherer', 730);
    run(game, 5);
    expect(cleric.hp).toBeGreaterThan(0);
    expect(foe.hp).toBe(foe.maxHp);
  });

  it('opens a safe deposit behind the keep for one gatherer', () => {
    const game = createGame(data, { seed: 2 });
    game.sides[0].gold = 2000;
    applyCommand(data, game, 0, { type: 'upgrade', group: 'keep', index: 0, upgrade: 'crystal' });
    applyCommand(data, game, 0, { type: 'build', plot: 0, building: 'lodge' });
    run(game, 30);
    const used = game.units.map((u) => u.gather?.deposit).sort();
    expect(used).toEqual(['home', 'home', 'home', 'keep']);
  });
});
