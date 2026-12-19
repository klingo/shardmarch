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
  /** Damage and healing done so far by this structure or the units it trained. */
  output: number;
}

export interface Unit {
  id: number;
  side: Owner;
  /** Monsters only: the wave whose strength they have, and their place in the nest. */
  wave?: number;
  post?: { x: number; y: number };
  /** Monsters only: the side whose unit hurt them last, which earns the claim points. */
  claimBy?: Side;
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
  /** A claimed monster: it fights for this side until it dies. */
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
  /** For claimed monsters: whom they fight for, while the damage stays the monsters' own. */
  team?: Side;
  damage: number;
  attackType: string;
  attackerId: number;
  home: number;
  unitType: string;
  melee: boolean;
  siege: number;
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
}

export type GameEvent =
  | { type: 'death'; side: Owner; x: number; y: number; unit: string; promoted: boolean }
  | { type: 'destroyed'; side: Side; x: number; y: number; kind: StructureKind }
  | { type: 'melee' | 'shot' | 'heal' | 'leap'; side: Owner; x: number; y: number; kind?: string }
  | { type: 'spawn'; side: Side; x: number; y: number; promoted: boolean }
  | { type: 'levelup'; side: Side; x: number; y: number }
  | { type: 'power'; side: Side; x: number; y: number; kind: string; radius: number }
  | { type: 'wave'; side: typeof HORDE; x: number; y: number; wave: number }
  | { type: 'claim'; side: Side; x: number; y: number; stage: number }
  | { type: 'march'; side: Owner; x: number; y: number }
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
  colossusWoken?: boolean;
  /** Training is halted until this time. */
  stalledUntil?: number;
  stats: SideStats;
}

export interface Game {
  tick: number;
  time: number;
  rng: number;
  nextId: number;
  sides: [SideState, SideState];
  units: Unit[];
  /** Invasion waves that have arrived, when the last one did and how large it was. */
  wave: number;
  /** How strong the monsters are; rises with each wild wave, not with claim reinforcements. */
  level: number;
  /** When the last overrun wave came. */
  waveAt: number;
  /** The end game: no more claims, only marching waves. */
  overrun: boolean;
  /** The side commanding the monsters until new wild ones appear. */
  claim: { side: Side; stage: number; until: number } | null;
  claims: number;
  /** When the current contest for the wild monsters began. */
  contestAt: number;
  /** Whether the wild monsters have left the nest for the keeps. */
  marching: boolean;
  /** Factor on monster health and attack, lower on Easy. */
  monsterStrength: number;
  claimPoints: [number, number];
  /** The unit that last hurt a wild monster, which the nest turns on. */
  provoker: number;
  projectiles: Projectile[];
  zones: Zone[];
  events: GameEvent[];
  winner: Side | 'draw' | null;
}
