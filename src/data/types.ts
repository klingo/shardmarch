export type AttackType = 'blade' | 'pierce' | 'crush' | 'magic';
export type ArmorType = 'cloth' | 'leather' | 'plate' | 'stone' | 'fortified';
export type Cost = { gold: number; crystals: number };

export interface Abilities {
  heal?: { amount: number; interval: number; range: number; targets: number };
  splash?: { radius: number };
  leap?: { range: number; cooldown: number };
  siege?: { multiplier: number };
  slow?: { factor: number; duration: number };
  burn?: { dps: number; duration: number };
  pierce?: { extra: number; length: number };
  lifesteal?: { fraction: number };
}

export interface UnitDef {
  name: string;
  sprite: string;
  text: string;
  hp: number;
  attack: number;
  attackType: AttackType;
  armorType: ArmorType;
  range: number;
  attackInterval: number;
  speed: number;
  /** Worth in bounty, experience and commander meter. */
  value: number;
  canHitAir: boolean;
  radius?: number;
  flying?: boolean;
  dodge?: number;
  crit?: number;
  critMult?: number;
  regen?: number;
  projectile?: string;
  abilities?: Abilities;
}

export interface UpgradeDef {
  name: string;
  text: string;
  levels: number;
  gold: number[];
  crystals: number[];
  value: number;
}

export interface SpawnerDef extends Cost {
  name: string;
  unit: string;
  sprite: string;
  hp: number;
  spawnInterval: number;
  /** One pair of choices per veterancy level above 1. */
  perks: string[][];
}

export interface GoldMineDef extends Cost {
  name: string;
  sprite: string;
  income: number;
  upgrades: Record<string, UpgradeDef>;
}

export interface LodgeDef extends Cost {
  name: string;
  sprite: string;
  unit: string;
  hp: number;
  gatherers: number;
  carry: number;
  deposits: Record<DepositId, { name: string; carryMultiplier: number }>;
  upgrades: Record<string, UpgradeDef>;
}

export type DepositId = 'home' | 'rich';

export interface DefenseDef {
  name: string;
  sprite: string;
  hp: number;
  attack: number;
  attackType: AttackType;
  range: number;
  attackInterval: number;
  projectile: string;
  /** Enemies shot at once. */
  targets?: number;
}
export interface TowerDef extends DefenseDef, Cost {}
export interface KeepDef extends DefenseDef {
  upgrades: Record<string, UpgradeDef>;
}

export type StatName =
  | 'hp' | 'attack' | 'range' | 'speed' | 'attackSpeed' | 'dodge' | 'crit' | 'regen'
  | 'thorns' | 'siege' | 'healAmount' | 'healSpeed' | 'healTargets' | 'splashRadius';

export interface Effect {
  stat: StatName;
  op: 'add' | 'mul';
  value: number;
}

export interface PerkDef {
  name: string;
  text: string;
  effects?: Effect[];
  abilities?: Abilities;
}

export interface TrackDef extends Effect {
  name: string;
  text: string;
}

export interface PowerDef {
  name: string;
  text: string;
  kind: 'meteor' | 'healRain' | 'frostNova';
  cost: number;
  radius: number;
  amount: number;
  delay?: number;
  duration?: number;
}

export interface FactionDef {
  id: string;
  name: string;
  teamColors: { left: [string, string]; right: [string, string] };
  units: Record<string, UnitDef>;
  spawnerUpgrades: Record<string, UpgradeDef>;
  spawners: Record<string, SpawnerDef>;
  goldMine: GoldMineDef;
  lodge: LodgeDef;
  towers: Record<string, TowerDef>;
  towerUpgrades: Record<string, UpgradeDef>;
  keep: KeepDef;
  research: {
    tracks: Record<string, TrackDef>;
    cost: { gold: number[]; crystals: number[] };
    units: Record<string, string[]>;
  };
  perks: Record<string, PerkDef>;
  powers: Record<string, PowerDef>;
}

export interface Rules {
  tickRate: number;
  field: {
    width: number;
    depth: number;
    mineX: number[];
    mineY: number[];
    keepX: number;
    plotX: number[];
    plotY: number[];
    towerX: number;
    towerY: number[];
    holdX: number;
    homeCrystalX: number;
    richCrystalX: number;
  };
  start: Cost;
  keepIncome: number;
  unitCap: number;
  demolishRefund: number;
  bountyScale: number;
  stance: { cooldown: number; chargeSpeed: number; chargeDamageTaken: number };
  aggroRadius: number;
  promoted: { hp: number; attack: number; scale: number };
  veterancy: { levels: number[]; xpPerDamage: number; xpPerHeal: number; xpPerKill: number; hpPerLevel: number; attackPerLevel: number };
  meter: { max: number; gainPerXp: number };
  gatherer: { loadTime: number; respawn: number };
  pacing: { shardstormStart: number; shardstormDps: number; shardstormRamp: number; hardEnd: number };
}

export interface Matchups {
  attackTypes: AttackType[];
  armorTypes: ArmorType[];
  multipliers: Record<AttackType, Record<ArmorType, number>>;
}

export interface GameData {
  rules: Rules;
  matchups: Matchups;
  factions: Record<string, FactionDef>;
  ai: AIConfig;
}

export interface StrategistParams {
  interval: number;
  mineEvery: number;
  startMines: number;
  maxMines: number;
  lodgeAt: number;
  maxLodges: number;
  towerAt: number;
  towers: number;
  /** How strongly unit match-ups steer what gets built. */
  counterWeight: number;
  /** Random spread of building scores: higher means sloppier choices. */
  noise: number;
  diversity: number;
  upgradeBias: number;
  meteorMin: number;
  smartStance: number;
  rebuild: number;
}

export interface AIConfig {
  easy: { interval: number; order: string[]; researchChance: number; powerChance: number };
  normal: StrategistParams;
  hard: StrategistParams;
}
