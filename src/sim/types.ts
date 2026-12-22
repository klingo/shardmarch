import type { Cost, DepositId } from '../data/types';

export type Side = 0 | 1;
/** The invading monsters belong to neither player. */
export const HORDE = 2;
export type Owner = Side | typeof HORDE;
export type Stance = 'advance' | 'hold' | 'charge';
export type StructureKind = 'spawner' | 'lodge' | 'mine' | 'tower' | 'keep';

/** Which enemy in range a tower or keep shoots at. */
export type Focus = 'closest' | 'furthest' | 'mostHp' | 'rangedFirst';

export interface Structure {
  id: number;
  kind: StructureKind;
  /** Spawner or tower id from the faction data; the kind itself otherwise. */
  type: string;
  side: Side;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  upgrades: Record<string, number>;
  spent: Cost;
  /** Training progress (spawner) or gatherer respawn progress (lodge), in seconds. */
  timer: number;
  cooldown: number;
  attackedAt: number;
  xp: number;
  level: number;
  perks: string[];
  /** Unit research bought at this building, by track. */
  research: Record<string, number>;
  /** Towers and keeps only; the closest enemy unless chosen otherwise. */
  focus?: Focus;
}

export interface Unit {
  id: number;
  side: Owner;
  /** Monsters only: their strength level. */
  wave?: number;
  type: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  radius: number;
  /** Structure that trained this unit. */
  home: number;
  level: number;
  perks: string[];
  promoted: boolean;
  /** Copied from the building that trained it. */
  research?: Record<string, number>;
  cooldown: number;
  healCooldown: number;
  leapCooldown: number;
  targetId: number;
  slowUntil: number;
  slowFactor: number;
  /** When the Colossus rose, for its entrance. */
  bornAt?: number;
  /** Where and when the last pounce began, so it can be drawn as a jump. */
  leapt?: { x: number; y: number; at: number };
  /** Frozen solid: no moving, attacking or healing. */
  frozenUntil?: number;
  /** No unit can heal it again before this time. */
  healedUntil?: number;
  /** A surge monster: it fights for this side until it dies. */
  loyal?: Side;
  /** A wild monster marching on this side's keep. */
  march?: Side;
  burnUntil: number;
  burnDps: number;
  burnHome: number;
  /** Who set this unit alight, for the damage report. */
  burnBy?: { side: Owner; type: string };
  attackedAt: number;
  struckAt: number;
  moving: boolean;
  facing: 1 | -1;
  /** The keep's repairman. */
  mend?: { working: boolean; fleeUntil: number };
  gather?: { phase: 'out' | 'load' | 'back' | 'wait'; timer: number; carry: number; deposit: DepositId };
}

/** Workers are not part of an army: they do not fight, count towards the cap or move the front line. */
export const isCivilian = (u: Unit) => u.gather !== undefined || u.mend !== undefined;

export interface Hit {
  targetId: number;
  side: Owner;
  /** For surge monsters: whom they fight for, while the damage stays the monsters' own. */
  team?: Side;
  damage: number;
  attackType: string;
  attackerId: number;
  home: number;
  unitType: string;
  melee: boolean;
  siege: number;
  /** Extra damage against flying units. */
  airDamage?: number;
  /** Splash and piercing reach both ground and air. */
  bothLayers?: boolean;
  splash?: number;
  slow?: { factor: number; duration: number };
  burn?: { dps: number; duration: number };
  pierce?: { extra: number; length: number };
  lifesteal?: number;
}

export interface Projectile {
  id: number;
  kind: string;
  x: number;
  y: number;
  tx: number;
  ty: number;
  speed: number;
  hit: Hit;
}

export interface Zone {
  id: number;
  kind: 'meteor' | 'healRain' | 'frostNova' | 'reinforce';
  side: Side;
  x: number;
  y: number;
  radius: number;
  amount: number;
  start: number;
  end: number;
  /** A Frost Nova has frozen whom it caught; those walking in later are spared. */
  spent?: boolean;
}

export type GameEvent =
  | { type: 'death'; side: Owner; x: number; y: number; unit: string; promoted: boolean }
  | { type: 'destroyed'; side: Side; x: number; y: number; kind: StructureKind }
  | { type: 'melee' | 'shot' | 'heal' | 'leap'; side: Owner; x: number; y: number; kind?: string }
  | { type: 'spawn'; side: Side; x: number; y: number; promoted: boolean }
  | { type: 'levelup'; side: Side; x: number; y: number }
  | { type: 'power'; side: Side; x: number; y: number; kind: string; radius: number }
  | { type: 'rift'; side: typeof HORDE; x: number; y: number }
  | { type: 'surge'; side: Side; x: number; y: number; level: number }
  | { type: 'eruption'; side: typeof HORDE; x: number; y: number; level: number }
  | { type: 'overrun'; side: typeof HORDE; x: number; y: number }
  | { type: 'colossus'; side: Side; x: number; y: number }
  | { type: 'slam'; side: Owner; x: number; y: number; radius: number }
  | { type: 'impact'; side: Owner; x: number; y: number; kind: string; radius: number };

export interface SideStats {
  kills: number;
  losses: number;
  spawned: number;
  goldEarned: number;
  crystalsEarned: number;
  keepDamage: number;
  bestMeteor: number;
  maxLevel: number;
  spawnerTypes: string[];
  unitDamage: Record<string, number>;
  unitHealing: Record<string, number>;
  unitSpawned: Record<string, number>;
}

export interface SideState {
  faction: string;
  /** Mercenary squads hired so far, and when the next can be. */
  hired?: number;
  mercenariesReadyAt?: number;
  gold: number;
  crystals: number;
  meter: number;
  /** Time from which each power can be used again. */
  powerReadyAt: Record<string, number>;
  stance: Stance;
  stanceReadyAt: number;
  plots: (Structure | null)[];
  mines: (Structure | null)[];
  towers: (Structure | null)[];
  keep: Structure;
  /** An army building has been destroyed; together with the keep's health this wakes the Colossus. */
  breached?: boolean;
  /** Colossi that have woken, and when the last one died. */
  colossusRisen?: number;
  colossusFellAt?: number;
  /** Per tower slot: the time from which it can be built on again. */
  towerReadyAt?: number[];
  stats: SideStats;
}

export interface Rift {
  /** The tug of war, from -1 (the right side's surge) to 1 (the left side's). */
  meter: number;
  /** Unit value each side has at the rift or beyond it. */
  hold: [number, number];
  surges: [number, number];
  /** The side of the latest surge, which alone may work the far crystals. */
  owner: Side | null;
  /** When monsters last appeared, or the rift opened. */
  quietSince: number;
  /** Overrun has been announced. */
  overrun?: boolean;
}

export interface Game {
  tick: number;
  time: number;
  rng: number;
  nextId: number;
  sides: [SideState, SideState];
  units: Unit[];
  /** Monster waves that have appeared. */
  wave: number;
  /** How strong the monsters are; rises with every wave. */
  level: number;
  /** The rift, once it has opened. */
  rift: Rift | null;
  /** Factor on monster health and attack, lower on Easy. */
  monsterStrength: number;
  projectiles: Projectile[];
  zones: Zone[];
  events: GameEvent[];
  winner: Side | 'draw' | null;
}
