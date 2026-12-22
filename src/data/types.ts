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
  /** Its area damage strikes ground and air units alike. */
  hitsBothLayers?: boolean;
  /** Picks a flyer within its range over anything on the ground. */
  prefersAir?: boolean;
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
  /** Extra damage against flying units, as a share. */
  airDamage?: number;
  projectile?: string;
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
  /** How much the computer opponent likes this building, found by watching what its units achieve. 1 if absent. */
  aiWeight?: number;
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
  | 'thorns' | 'siege' | 'healAmount' | 'healSpeed' | 'healTargets' | 'splashRadius' | 'airDamage';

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
  /** When the Shard Colossus wakes, how many seconds it lasts unharmed, how far past the rift it marches and how fast it moves and strikes while frozen. */
  colossus: { keepBelow: number; lifetime: number; beyond: number; frostSpeed: number };
  /** Seconds a tower plot stays unusable after its tower is destroyed. */
  towerRebuild: number;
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

/** The shard rift in the middle of the field, fought over by holding it. */
export interface Invasion {
  start: number;
  warning: number;
  count: { base: number; perWave: number; max: number };
  /** Factor on monster health and attack per difficulty. */
  strength: Record<string, number>;
  /** Half the width of the rift: units this close to the middle, or beyond it, hold it. */
  radius: number;
  /** Seconds to fill the meter while only one side holds the rift. */
  charge: number;
  /** Factor on a side's charge time for every surge it has already had. */
  chargeGrowth: number;
  /** Unit value both sides need there together before the meter moves. */
  minHold: number;
  /** Seconds without monsters appearing after which wild ones erupt. */
  eruptAfter: number;
  /** Surges it takes to raise the monsters by a level. */
  surgesPerLevel: number;
  /** Seconds after the rift opens when Overrun begins: from then on every eruption is a level stronger. */
  overrunAfter: number;
  /** Strength level of the first wave. */
  startLevel: number;
  /** A start later than `after` adds a level to the first wave for every `every` seconds. */
  late: { after: number; every: number };
  /** Factor on monster health and attack per level. */
  growth: { hp: number; attack: number };
  color: [string, string];
  /** Monster mix of successive waves, repeating. */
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
  /** Buildings of the dearest crystal kind it works towards once crystals allow. */
  elite: number;
  /** The most towers it ever builds; lost ones are replaced only up to this. Unlimited if absent. */
  towerBuys?: number;
  /** The most upgrade levels it puts into one tower. Unlimited if absent. */
  towerUpgrades?: number;
  /** 1 to buy the Keep Crystal as soon as the home crystals are cut off. */
  safeCrystals?: number;
  /** How strongly the buildings' `aiWeight` counts. */
  weightPower?: number;
  /** Fewest seconds between changes of stance. */
  stanceEvery?: number;
  /** Factor on how much each building is wanted, by building id. 1 if absent. */
  weights?: Record<string, number>;
  /** 1 to hire mercenaries even with gold that was being put aside for the Colossus. */
  mercsFirst?: number;
  /** 1 to spend what was put aside while the base is under attack. */
  releaseFund?: number;
  /** 1 not to build Gatherer Lodges while the base is under attack. */
  safeLodges?: number;
  /** 1 to spend what piles up late: mercenaries with plots still free, one more dear building for crystals. */
  spare?: number;
  /** Seconds before the rift opens in which gold and meter are held back for one strike. */
  hoard?: number;
  /** Defends until its army is worth this share of the enemy's, then charges, while the rift is open. */
  muster?: number;
  /** Casts Meteor on enemies at the rift when there are at most this many. */
  blockers?: number;
  /** Surge monsters it takes to advance with its own, or fall back from the enemy's. */
  surgeRide?: number;
  /** Seconds between looks at what the opponent has; 0 or absent keeps the same settings throughout. */
  adapt?: number;
  /** Settings to switch to against kinds of army; the first that fits is taken. */
  counters?: CounterStrategy[];
}

export interface CounterStrategy {
  name: string;
  /** All that are given must hold: tower count, shares of the army, or an early army with little economy. */
  when: { towers?: number; flying?: number; ranged?: number; melee?: number; rushBefore?: number };
  params: Partial<StrategistParams>;
}

export interface AIConfig {
  easy: { interval: number; order: string[]; researchChance: number; powerChance: number };
  normal: StrategistParams;
  hard: StrategistParams;
}
