import type { GameData } from '../data/types';
import { slotPosition } from './layout';
import type { Game, Side, SideState, Structure, StructureKind } from './types';

export function createStructure(
  data: GameData,
  id: number,
  side: Side,
  kind: StructureKind,
  type: string,
  index: number,
  hp: number,
): Structure {
  return {
    id, kind, type, side,
    ...slotPosition(data, side, kind, index),
    hp, maxHp: hp,
    upgrades: {},
    spent: { gold: 0, crystals: 0 },
    timer: 0, cooldown: 0, attackedAt: -99,
    xp: 0, level: 1, perks: [], research: {}, output: 0,
  };
}

export interface GameOptions {
  /** The computer opponent's difficulty, which may weaken the monsters. */
  difficulty?: string;
  factions?: [string, string];
  seed?: number;
}

export function createGame(data: GameData, options: GameOptions = {}): Game {
  const factions = options.factions ?? [Object.keys(data.factions)[0], Object.keys(data.factions)[0]];
  const side = (s: Side): SideState => {
    const faction = data.factions[factions[s]];
    if (!faction) throw new Error(`Unknown faction "${factions[s]}"`);
    return {
      faction: factions[s],
      gold: data.rules.start.gold,
      crystals: data.rules.start.crystals,
      meter: 0,
      powerReadyAt: {},
      stance: 'advance',
      stanceReadyAt: 0,
      plots: data.rules.field.plots.map(() => null),
      mines: data.rules.field.mines.map(() => null),
      towers: data.rules.field.towers.map(() => null),
      keep: createStructure(data, s + 1, s, 'keep', 'keep', 0, faction.keep.hp),
      stats: {
        kills: 0, losses: 0, spawned: 0, goldEarned: 0, crystalsEarned: 0, keepDamage: 0,
        bestMeteor: 0, maxLevel: 1, spawnerTypes: [], unitDamage: {}, unitHealing: {}, unitSpawned: {},
      },
    };
  };
  return {
    tick: 0,
    time: 0,
    rng: (options.seed ?? 1) | 0,
    nextId: 3,
    sides: [side(0), side(1)],
    units: [],
    wave: 0,
    level: 0, waveAt: 0, overrun: false, claim: null, claims: 0, contestAt: 0, marching: false, monsterStrength: data.invasion.strength[options.difficulty ?? ''] ?? 1, claimPoints: [0, 0], provoker: 0,
    projectiles: [],
    zones: [],
    events: [],
    winner: null,
  };
}
