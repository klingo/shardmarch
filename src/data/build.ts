import type { AIConfig, FactionDef, GameData, Invasion, Matchups, Rules } from './types';

/** Raw JSON as read from disk: shared files plus one record of files per faction folder. */
export interface RawData {
  rules: unknown;
  matchups: unknown;
  ai: unknown;
  invasion: unknown;
  factions: Record<string, Record<string, unknown>>;
}

const FILES = ['faction', 'units', 'buildings', 'defenses', 'research', 'perks', 'powers'] as const;

export function buildGameData(raw: RawData): GameData {
  const factions: Record<string, FactionDef> = {};
  for (const [folder, files] of Object.entries(raw.factions)) {
    for (const name of FILES) {
      if (!files[name]) throw new Error(`Faction "${folder}" is missing ${name}.json`);
    }
    const f = files as Record<(typeof FILES)[number], any>;
    factions[folder] = structuredClone({
      ...f.faction,
      units: f.units,
      spawnerUpgrades: f.buildings.spawnerUpgrades,
      spawners: f.buildings.spawners,
      goldMine: f.buildings.goldMine,
      lodge: f.buildings.lodge,
      towers: f.defenses.towers,
      towerUpgrades: f.defenses.towerUpgrades,
      keep: f.defenses.keep,
      research: f.research,
      perks: f.perks,
      powers: f.powers,
    }) as FactionDef;
  }
  const data: GameData = {
    rules: structuredClone(raw.rules) as Rules,
    matchups: structuredClone(raw.matchups) as Matchups,
    ai: structuredClone(raw.ai) as AIConfig,
    invasion: structuredClone(raw.invasion) as Invasion,
    factions,
  };
  const errors = validate(data);
  if (errors.length) throw new Error(`Invalid game data:\n  ${errors.join('\n  ')}`);
  return data;
}

export function validate(data: GameData): string[] {
  const errors: string[] = [];
  const num = (obj: any, keys: string[], where: string) => {
    for (const k of keys) {
      const v = obj?.[k];
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) errors.push(`${where}.${k} must be a non-negative number`);
    }
  };
  const { matchups, rules } = data;
  for (const a of matchups.attackTypes) num(matchups.multipliers[a], matchups.armorTypes, `matchups.${a}`);
  num(rules, ['tickRate', 'keepIncome', 'unitCap', 'healGap', 'demolishRefund', 'bountyScale', 'aggroRadius'], 'rules');
  num(rules.field, ['width', 'depth', 'keepX', 'holdX', 'rangedHoldX', 'homeCrystalX', 'keepCrystalX', 'richCrystalX'], 'rules.field');
  num(rules.start, ['gold', 'crystals'], 'rules.start');
  num(rules, ['towerRebuild'], 'rules');
  num(rules.colossus, ['keepBelow', 'lifetime', 'beyond', 'frostSpeed'], 'rules.colossus');

  const upgrades = (list: Record<string, any>, where: string) => {
    for (const [id, u] of Object.entries(list ?? {})) {
      num(u, ['levels', 'value'], `${where}.${id}`);
      if (u.gold?.length < u.levels || u.crystals?.length < u.levels) errors.push(`${where}.${id} needs a gold and crystal cost per level`);
    }
  };

  const { invasion } = data;
  num(invasion, ['start', 'warning', 'radius', 'charge', 'chargeGrowth', 'minHold', 'eruptAfter', 'startLevel', 'surgesPerLevel', 'overrunAfter'], 'invasion');
  if (!(invasion.surgesPerLevel >= 1)) errors.push('invasion.surgesPerLevel must be at least 1');
  num(invasion.late, ['after', 'every'], 'invasion.late');
  num(invasion.count, ['base', 'perWave', 'max'], 'invasion.count');
  num(invasion.growth, ['hp', 'attack'], 'invasion.growth');
  for (const [id, u] of Object.entries(invasion.units)) {
    num(u, ['hp', 'attack', 'range', 'attackInterval', 'speed', 'value'], `invasion.units.${id}`);
    if (!matchups.attackTypes.includes(u.attackType) || !matchups.armorTypes.includes(u.armorType)) errors.push(`invasion.units.${id}: unknown attack or armor type`);
  }
  for (const id of invasion.waves.flat()) if (!invasion.units[id]) errors.push(`invasion.waves: unknown monster "${id}"`);

  const AI_KEYS = [
    'interval', 'mineEvery', 'startMines', 'maxMines', 'lodgeAt', 'maxLodges', 'towerAt', 'towers', 'counterWeight', 'noise',
    'diversity', 'upgradeBias', 'meteorMin', 'smartStance', 'rebuild', 'aim', 'colossus', 'saveShare', 'holdBelow', 'opportunist', 'elite',
  ];
  const spawnerIds = new Set(Object.values(data.factions).flatMap((f) => Object.keys(f.spawners)));
  const weights = (w: Record<string, number> | undefined, where: string) => {
    for (const id of Object.keys(w ?? {})) {
      if (!spawnerIds.has(id)) errors.push(`${where}: unknown building "${id}"`);
      num(w, [id], where);
    }
  };
  for (const level of ['normal', 'hard'] as const) {
    const params = data.ai[level];
    num(params, AI_KEYS, `ai.${level}`);
    weights(params.weights, `ai.${level}.weights`);
    if (params.adapt !== undefined) num(params, ['adapt'], `ai.${level}`);
    for (const c of params.counters ?? []) {
      const at = `ai.${level}.counters.${c.name}`;
      if (!c.name || !c.when || !c.params) errors.push(`${at} needs a name, "when" and "params"`);
      num(c.when, Object.keys(c.when ?? {}), `${at}.when`);
      for (const k of Object.keys(c.when ?? {})) if (!['towers', 'flying', 'ranged', 'melee', 'rushBefore'].includes(k)) errors.push(`${at}.when: unknown "${k}"`);
      weights(c.params?.weights, `${at}.params.weights`);
    }
  }

  for (const f of Object.values(data.factions)) {
    const at = `factions.${f.id}`;
    const attackType = (t: string, where: string) => {
      if (!matchups.attackTypes.includes(t as any)) errors.push(`${where}: unknown attack type "${t}"`);
    };
    for (const [id, u] of Object.entries(f.units)) {
      num(u, ['hp', 'attack', 'range', 'attackInterval', 'speed', 'value'], `${at}.units.${id}`);
      if (u.limit !== undefined) num(u, ['limit'], `${at}.units.${id}`);
      if (u.airDamage !== undefined) num(u, ['airDamage'], `${at}.units.${id}`);
      attackType(u.attackType, `${at}.units.${id}`);
      if (!matchups.armorTypes.includes(u.armorType)) errors.push(`${at}.units.${id}: unknown armor type "${u.armorType}"`);
    }
    for (const [id, s] of Object.entries(f.spawners)) {
      num(s, ['gold', 'crystals', 'hp', 'spawnInterval'], `${at}.spawners.${id}`);
      if (s.aiWeight !== undefined) num(s, ['aiWeight'], `${at}.spawners.${id}`);
      if (!f.units[s.unit]) errors.push(`${at}.spawners.${id}: unknown unit "${s.unit}"`);
      for (const p of (s.perks ?? []).flat()) if (!f.perks[p]) errors.push(`${at}.spawners.${id}: unknown perk "${p}"`);
    }
    num(f.goldMine, ['gold', 'crystals', 'income'], `${at}.goldMine`);
    num(f.lodge, ['gold', 'crystals', 'hp', 'gatherers', 'carry'], `${at}.lodge`);
    for (const d of f.lodge.deposits) {
      num(d, ['limit', 'carryMultiplier'], `${at}.lodge.deposits.${d.id}`);
      if (!['keep', 'home', 'rich', 'enemy'].includes(d.id)) errors.push(`${at}.lodge.deposits: unknown deposit "${d.id}"`);
    }
    if (!f.units[f.lodge.unit]) errors.push(`${at}.lodge: unknown unit "${f.lodge.unit}"`);
    for (const [id, t] of Object.entries(f.towers)) {
      num(t, ['gold', 'crystals', 'hp', 'attack', 'range', 'attackInterval'], `${at}.towers.${id}`);
      attackType(t.attackType, `${at}.towers.${id}`);
      for (const p of (t.perks ?? []).flat()) if (!f.perks[p]) errors.push(`${at}.towers.${id}: unknown perk "${p}"`);
    }
    num(f.keep, ['hp', 'attack', 'range', 'attackInterval'], `${at}.keep`);
    upgrades(f.spawnerUpgrades, `${at}.spawnerUpgrades`);
    upgrades(f.towerUpgrades, `${at}.towerUpgrades`);
    upgrades(f.keep.upgrades, `${at}.keep.upgrades`);
    upgrades(f.goldMine.upgrades, `${at}.goldMine.upgrades`);
    upgrades(f.lodge.upgrades, `${at}.lodge.upgrades`);
    for (const [unit, tracks] of Object.entries(f.research.units)) {
      if (!f.units[unit]) errors.push(`${at}.research: unknown unit "${unit}"`);
      for (const t of tracks) if (!f.research.tracks[t]) errors.push(`${at}.research.${unit}: unknown track "${t}"`);
    }
    num(f.mercenaries, ['gold', 'priceGrowth', 'cooldown'], `${at}.mercenaries`);
    for (const unit of Object.keys(f.mercenaries.squad)) if (!f.units[unit]) errors.push(`${at}.mercenaries: unknown unit "${unit}"`);
    for (const [id, p] of Object.entries(f.powers)) num(p, ['cost', 'cooldown', 'radius', 'amount'], `${at}.powers.${id}`);
    for (const [id, p] of Object.entries(f.powers)) {
      for (const unit of Object.keys(p.squad ?? {})) if (!f.units[unit]) errors.push(`${at}.powers.${id}: unknown unit "${unit}"`);
    }
  }
  return errors;
}
