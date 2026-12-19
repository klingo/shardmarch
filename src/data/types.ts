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
  /** Drawn this many times larger. */
  scale?: number;
  flying?: boolean;
  /** The most of this unit a side can have alive; its building waits meanwhile. */
  limit?: number;
  dodge?: number;
  crit?: number;
  critMult?: number;
  regen?: number;
  projectile?: string;
  /** Monsters only: the longer range they have while guarding their nest. */
  nestRange?: number;
  abilities?: Abilities;
}

/** How a perk changes the appearance of a unit. */
export interface UnitLook {
  /** Palette letters of the sprite replaced by another colour. */
  swap?: Record<string, string>;
  cape?: string;
  plume?: string;
  halo?: string;
  glint?: string;
  motes?: string;
  spikes?: string;
  projectile?: string;
}

export interface UpgradeDef {
  /** Decoration drawn on the building for each level bought. */
  look?: string;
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
  /** Filled in this order; each takes at most `limit` gatherers per side. */
  deposits: { id: DepositId; name: string; limit: number; carryMultiplier: number; needs?: string }[];
  upgrades: Record<string, UpgradeDef>;
}

export type DepositId = 'keep' | 'home' | 'rich' | 'enemy';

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
export interface TowerDef extends DefenseDef, Cost {
  /** One pair of choices per veterancy level above 1. */
  perks: string[][];
}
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
  look?: UnitLook;
  name: string;
  text: string;
  effects?: Effect[];
  abilities?: Abilities;
}

export interface TrackDef extends Effect {
  /** Decoration drawn on units that have this research. */
  look?: string;
  name: string;
  text: string;
}

export interface PowerDef {
  name: string;
  text: string;
  kind: 'meteor' | 'healRain' | 'frostNova' | 'reinforce';
  cost: number;
  /** Seconds before this power can be used again. */
  cooldown: number;
  /** Units a reinforcement brings. */
  squad?: Record<string, number>;
  /** The squad arrives promoted and fully researched. */
  elite?: boolean;
  radius: number;
  amount: number;
  delay?: number;
  duration?: number;
}

export interface FactionDef {
  id: string;
  name: string;
  /** Shown when choosing a faction. */
  text: string;
  teamColors: { left: [string, string]; right: [string, string] };
  /** A squad that can be hired for gold, dearer each time. */
  mercenaries: { name: string; text: string; gold: number; priceGrowth: number; cooldown: number; squad: Record<string, number> };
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
    keepX: number;
    /** [x, depth] of each tower, gold mine slot and building plot, as seen by the left side. */
    towers: [number, number][];
    mines: [number, number][];
    plots: [number, number][];
    holdX: number;
    /** Ranged units and healers wait here on Defend, behind the towers. */
    rangedHoldX: number;
    homeCrystalX: number;
    keepCrystalX: number;
    richCrystalX: number;
  };
  start: Cost;
  keepIncome: number;
  unitCap: number;
  /** Seconds after a heal before the same ally can be healed by a unit again. */
  healGap: number;
  /** When the Shard Colossus wakes, and how many seconds it lasts unharmed. */
  /** shockwave: damage to enemies on its half as it wakes. stall: seconds enemy buildings stop training. */
  colossus: { keepBelow: number; lifetime: number; shockwave: number; stall: number };
  /** Seconds until a keep replaces a lost repairman. */
  repairmanRespawn: number;
  /** Each building of a type already owned multiplies the price of the next by this. */
  duplicateCostFactor: number;
  demolishRefund: number;
  bountyScale: number;
  stance: { cooldown: number; chargeSpeed: number; chargeDamageTaken: number };
  aggroRadius: number;
  promoted: { hp: number; attack: number; scale: number };
  veterancy: { levels: number[]; towerLevels: number[]; xpPerDamage: number; xpPerHeal: number; xpPerKill: number; hpPerLevel: number; attackPerLevel: number };
  /** Filled by losing units and buildings, so that it helps whoever is behind. */
  meter: { max: number; gainPerXp: number; perBuilding: number };
  /** Gatherers stay away from a crystal with an enemy this close to it. */
  gatherer: { loadTime: number; respawn: number; danger: number };
  /** Safety limit: whoever has more keep health then wins. */
  pacing: { hardEnd: number };
}

export interface Matchups {
  attackTypes: AttackType[];
  armorTypes: ArmorType[];
  multipliers: Record<AttackType, Record<ArmorType, number>>;
}

/** Monsters that nest in the middle of the field and can be claimed by either side. */
export interface Invasion {
  start: number;
  /** Seconds of notice before the first wave. */
  warning: number;
  /** Shortest time between waves. */
  interval: number;
  count: { base: number; perWave: number; max: number };
  /** Seconds without a first claim after which the monsters march on the keeps. */
  marchAfter: number;
  /** Factor on monster health and attack per difficulty; 1 where none is given. */
  strength: Record<string, number>;
  /** Claim points needed to command the monsters the first time, and the factor for each claim after. */
  goal: number;
  goalGrowth: number;
  /** Strength level of the first wave. */
  startLevel: number;
  /** Seconds after a claim before new wild monsters appear. */
  rest: number;
  /** Monsters the winner of a claim gets, more with each claim. */
  army: { base: number; perClaim: number; max: number };
  /** Levels of extra strength for a claimed horde, per claim after the first, at most twice. */
  boost: number;
  /**
   * The end game: `after` seconds of invasion claiming stops and a wave `levels` stronger marches out
   * every `every` seconds, up to `max` wild monsters at once.
   */
  overrun: { after: number; every: number; levels: number; max: number };
  /** How far from the nest wild monsters will go. Must exceed every unit's range. */
  leash: number;
  /** Factor per wave on monster health and attack. */
  growth: { hp: number; attack: number };
  color: [string, string];
  /** Compositions that repeat in turn; each entry is one monster type. */
  waves: string[][];
  units: Record<string, UnitDef>;
}

export interface GameData {
  rules: Rules;
  invasion: Invasion;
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
  /** Whether towers pick their targets to suit the attackers. */
  aim: number;
  /** Seconds after which spare gold goes to the Shard Colossus; 0 means never. */
  colossus: number;
  /** Share of its earnings put aside for it from then on, so that it is bought at all. */
  saveShare: number;
  /** Falls back to Defend while its army is worth less than this share of the enemy's. */
  holdBelow: number;
  /** 1 to attack weak moments with everything, counter with research and save lesser spells. */
  opportunist: number;
  /** Golem Forges it works towards once crystals allow. */
  elite: number;
}

export interface AIConfig {
  easy: { interval: number; order: string[]; researchChance: number; powerChance: number };
  normal: StrategistParams;
  hard: StrategistParams;
}
