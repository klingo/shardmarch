import type { Cost, GameData, UpgradeDef } from '../data/types';
import { buildingSprite } from '../render/buildings';
import type { Slot } from '../render/renderer';
import { type Command, maxLodges, pendingPerks, quote, buildCost, structureAt, upgradesFor } from '../sim/commands';
import { defenseStats, unitStats } from '../sim/stats';
import { mercenaryPrice } from '../sim/commands';
import { armySize } from '../sim/step';
import { claimGoal } from '../sim/invasion';
import { type Focus, type Game, type Structure, isCivilian } from '../sim/types';
import { icon } from './icons';
import { towerTip } from './info';
import { clock } from './records';

export type Placing = { group: 'plot' | 'mine' | 'tower'; id: string } | null;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/\n/g, '&#10;');

const price = (c: Cost) =>
  [c.gold ? `<i class="gold"></i>${c.gold}` : '', c.crystals ? `<i class="crystal"></i>${c.crystals}` : ''].join(' ') || 'Free';

/** A button that sends a command; it is greyed out while the command is not possible. */
const commandButton = (command: Command, label: string, tip: string, cost?: Cost, extra = '') =>
  `<button class="cmd ${extra}" data-cmd="${esc(JSON.stringify(command))}" data-tip="${esc(tip)}">` +
  `<span>${label}</span>${cost ? `<small>${price(cost)}</small>` : ''}</button>`;

export interface Card {
  id: string;
  group: 'plot' | 'mine' | 'tower';
  name: string;
  sprite: string;
  cost: Cost;
  key: string;
  tip: string;
  /** Unit whose picture card replaces the text tooltip. */
  unit?: string;
}

export function buildCards(data: GameData, factionId: string): Card[] {
  const f = data.factions[factionId];
  const spawners = Object.entries(f.spawners).map(([id, b], i): Card => ({
    id, group: 'plot', name: b.name, sprite: b.sprite, cost: b, key: String(i + 1), tip: b.name, unit: b.unit,
  }));
  const towerKeys = ['T', 'Y', 'U', 'I'];
  return [
    ...spawners,
    { id: 'lodge', group: 'plot', name: f.lodge.name, sprite: f.lodge.sprite, cost: f.lodge, key: 'G',
      tip: `${f.lodge.name}: gathers crystals. The farther the crystal, the more each load is worth. Uses a building plot.` },
    { id: 'mine', group: 'mine', name: f.goldMine.name, sprite: f.goldMine.sprite, cost: f.goldMine, key: 'M',
      tip: `${f.goldMine.name}: +${f.goldMine.income} gold per second.` },
    ...Object.entries(f.towers).map(([id, t], i): Card => ({
      id, group: 'tower', name: t.name, sprite: t.sprite, cost: t, key: towerKeys[i], tip: towerTip(data, f, id),
    })),
  ];
}

export function fillBuildBar(data: GameData, factionId: string, team: [string, string]) {
  const bar = $('build');
  bar.innerHTML = '';
  for (const card of buildCards(data, factionId)) {
    const button = document.createElement('button');
    button.className = 'card';
    button.dataset.card = card.id;
    button.dataset.tip = card.tip;
    if (card.unit) button.dataset.unit = card.unit;
    const picture = document.createElement('canvas');
    const sprite = buildingSprite(card.sprite, team, false);
    picture.width = sprite.width;
    picture.height = sprite.height;
    picture.getContext('2d')!.drawImage(sprite, 0, 0);
    button.append(picture);
    button.insertAdjacentHTML('beforeend', `<b>${card.key}</b><small>${price(card.cost)}</small>`);
    bar.append(button);
  }
}

/** Powers from cheapest to most expensive, which is also the order of their keys. */
export const powerOrder = (data: GameData, factionId: string) =>
  Object.entries(data.factions[factionId].powers).sort((a, b) => a[1].cost - b[1].cost);

export function fillActions(data: GameData, factionId: string) {
  const stances: [string, string, string, string][] = [
    ['hold', 'Defend', 'Z', 'Fall back to your towers and defend them. Ranged units stay behind the towers.'],
    ['advance', 'Advance', 'X', 'March on the enemy at normal pace.'],
    ['charge', 'Charge', 'C', `March ${Math.round((data.rules.stance.chargeSpeed - 1) * 100)}% faster, but take ${Math.round((data.rules.stance.chargeDamageTaken - 1) * 100)}% more damage.`],
  ];
  const powers = powerOrder(data, factionId);
  $('actions').innerHTML =
    `<div class="row">${stances
      .map(([stance, name, key, tip]) => `<button class="stance cmd" data-stance="${stance}" data-cmd="${esc(JSON.stringify({ type: 'stance', stance }))}" data-tip="${esc(tip)}">${name}<b>${key}</b><i class="cool" hidden></i></button>`)
      .join('')}<button class="merc cmd" data-cmd="${esc(JSON.stringify({ type: 'mercenaries' }))}" data-tip="">Hire<b>N</b><small></small><i class="cool" hidden></i></button></div>` +
    `<div class="meter" data-tip="Commander meter: fills as you lose units and buildings to enemy units and towers."><div id="meterFill"></div><span id="meterText"></span></div>` +
    `<div class="row">${powers
      .map(([id, p], i) => `<button class="power" data-power="${id}" data-tip="${esc(`${p.name}: ${p.text}\nCosts ${p.cost}, ready again after ${p.cooldown}s.`)}">${p.name}<b>${'QWER'[i] ?? ''}</b><small></small><i class="cool" hidden></i></button>`)
      .join('')}</div>`;
}

/** Lays the seconds left over a button that cannot be used yet. */
function cooldown(button: HTMLElement, seconds: number) {
  const cover = button.querySelector<HTMLElement>('.cool')!;
  cover.hidden = seconds <= 0;
  if (seconds > 0) cover.textContent = String(seconds);
  button.classList.toggle('cooling', seconds > 0);
}

const levels = (have: number, max: number) => `<em>${'■'.repeat(have)}${'□'.repeat(Math.max(0, max - have))}</em>`;

const MAX = '<small class="max">MAX</small>';
const pips = (have: number, max: number) => `<span class="pips">${levels(have, max)}</span>`;

const total = (def: UpgradeDef) => [...def.gold, ...def.crystals].reduce((n, c) => n + c, 0);

function upgradeButtons(data: GameData, game: Game, slot: Slot, s: Structure): string {
  // Upgrades that open a crystal deposit get a row of their own.
  const opens = new Set(data.factions[game.sides[0].faction].lodge.deposits.map((d) => d.needs));
  const shared = Object.keys(data.factions[game.sides[0].faction].towerUpgrades);
  const place = (id: string) => (shared.includes(id) ? shared.indexOf(id) : shared.length);
  const buttons = (unlocks: boolean) =>
    Object.entries(upgradesFor(data, game, s))
      .filter(([upgrade]) => (s.kind === 'keep' && (opens.has(upgrade) || upgrade === 'repair' || upgrade === 'colossus')) === unlocks)
      // Upgrades the keep shares with towers keep the towers' order; its special ones go cheapest first.
      .sort(([i, a], [j, b]) => (s.kind !== 'keep' ? 0 : unlocks ? total(a) - total(b) : place(i) - place(j)))
      .map(([upgrade, def]: [string, UpgradeDef]) => {
        const level = s.upgrades[upgrade] ?? 0;
        const cost = level < def.levels ? { gold: def.gold[level], crystals: def.crystals[level] } : undefined;
        const picture = opens.has(upgrade) ? `<i>${icon('crystal', def.name)}+${icon('count', 'gatherer')}</i>` : `${icon(upgrade, def.name)}${pips(level, def.levels)}`;
        return commandButton({ type: 'upgrade', group: slot.group, index: slot.index, upgrade }, `${picture}${cost ? '' : MAX}`, `${def.name}: ${def.text}`, cost, 'icons');
      })
      .join('');
  const extra = buttons(true);
  return buttons(false) + (extra ? `<div class="break"></div>${extra}` : '');
}

const FOCUSES: [Focus, string, string][] = [
  ['closest', 'Closest', 'Shoot the nearest enemy.'],
  ['furthest', 'Furthest', 'Shoot the farthest enemy in range, such as archers behind their front line.'],
  ['mostHp', 'Most HP', 'Shoot the enemy with the most health left.'],
  ['rangedFirst', 'Ranged first', 'Shoot archers, mages and other ranged attackers before anyone else.'],
];

const focusButtons = (slot: Slot, s: Structure) =>
  `<div class="focus"><span>Target:</span>${FOCUSES.map(([focus, name, tip]) =>
    commandButton({ type: 'target', group: slot.group as 'tower', index: slot.index, focus }, name, tip, undefined, (s.focus ?? 'closest') === focus ? 'active' : ''),
  ).join('')}</div>`;

function researchButtons(data: GameData, game: Game, plot: number, b: Structure, unit: string): string {
  const s = game.sides[0];
  const f = data.factions[s.faction];
  return (f.research.units[unit] ?? [])
    .map((track) => {
      const def = f.research.tracks[track];
      const level = b.research[track] ?? 0;
      const max = f.research.cost.gold.length;
      const cost = level < max ? { gold: f.research.cost.gold[level], crystals: f.research.cost.crystals[level] } : undefined;
      return commandButton({ type: 'research', plot, track }, `${icon(track, def.name)}${pips(level, max)}${cost ? '' : MAX}`, `${def.name}: ${def.text} for ${f.units[unit].name}s from this building.`, cost, 'icons');
    })
    .join('');
}

const demolish = (data: GameData, slot: Slot) =>
  commandButton(
    { type: 'demolish', group: slot.group as 'plot', index: slot.index },
    icon('demolish', 'Demolish'),
    `Demolish: returns ${Math.round(data.rules.demolishRefund * 100)}% of what was spent, less for damage.`,
    undefined,
    'danger icons',
  );

function levelUp(data: GameData, game: Game, slot: Slot, s: Structure): string {
  const f = data.factions[game.sides[0].faction];
  const perks = pendingPerks(data, game, s);
  if (!perks) return '';
  const group = s.kind === 'tower' ? ('tower' as const) : undefined;
  return `<div class="levelup"><b>★ LEVEL UP! ★</b>${perks
    .map((perk) => commandButton({ type: 'perk', plot: slot.index, perk, group }, `${f.perks[perk].name}<i>${f.perks[perk].text}</i>`, f.perks[perk].text, undefined, 'perk'))
    .join('')}</div>`;
}

/** Content of the selection panel. Returns the markup and a list of live numbers. */
function panelContent(data: GameData, game: Game, slot: Slot | null): string {
  const s = game.sides[0];
  const f = data.factions[s.faction];
  if (!slot) {
    return `<p class="hint">Click a building to upgrade it, or a card to build.</p>`;
  }
  const target = structureAt(game, 0, slot.group, slot.index);
  if (!target) {
    const names = { plot: 'building plot', mine: 'mine plot', tower: 'tower plot', keep: 'keep' };
    return `<h3>Empty ${names[slot.group]}</h3>`;
  }
  const head = (title: string, sub: string) => `<h3>${title} <small>${sub}</small></h3><div class="live" id="live"></div>`;

  if (target.kind === 'spawner') {
    const def = f.spawners[target.type];
    const chosen = target.perks.map((p) => f.perks[p].name).join(', ');
    return (
      `<div class="split"><div>` +
      head(`${def.name} ${'I'.repeat(target.level)}`, chosen) +
      `<div class="grid">${upgradeButtons(data, game, slot, target)}${demolish(data, slot)}</div>` +
      `<div class="unitline"><h4 data-unit="${def.unit}" data-tip="${esc(f.units[def.unit].name)}">${f.units[def.unit].name} ⓘ</h4><div class="live" id="liveUnit"></div></div>` +
      `<div class="grid">${researchButtons(data, game, slot.index, target, def.unit)}</div>` +
      `</div>${levelUp(data, game, slot, target)}</div>`
    );
  }
  if (target.kind === 'lodge') {
    const order = f.lodge.deposits.map((d) => `${d.name} (${d.limit})`).join(', then ');
    const worth = f.lodge.deposits.map((d) => `${d.name} ${Math.round((f.lodge.carry + (target.upgrades.carry ?? 0) * f.lodge.upgrades.carry.value) * d.carryMultiplier)}`).join(' · ');
    return (
      head(f.lodge.name, `<span data-tip="${esc(`Gatherers fill the ${order}. At most ${maxLodges(f.lodge)} lodges.`)}">ⓘ</span>`) +
      `<p class="hint">Crystals per load: ${worth}</p>` +
      `<div class="grid">${upgradeButtons(data, game, slot, target)}${demolish(data, slot)}</div>`
    );
  }
  if (target.kind === 'mine') {
    return head(f.goldMine.name, '') + `<div class="grid">${upgradeButtons(data, game, slot, target)}${demolish(data, slot)}</div>`;
  }
  const isKeep = target.kind === 'keep';
  const def = isKeep ? f.keep : f.towers[target.type];
  const chosen = target.perks.map((p) => f.perks[p].name).join(', ');
  return (
    `<div class="split"><div>` +
    head(isKeep ? def.name : `${def.name} ${'I'.repeat(target.level)}`, isKeep ? '' : `${icon(f.towers[target.type].attackType)} ${chosen}`) +
    `<div class="grid">${upgradeButtons(data, game, slot, target)}${isKeep ? '' : demolish(data, slot)}</div>` +
    focusButtons(slot, target) +
    `</div>${levelUp(data, game, slot, target)}</div>`
  );
}

const stat = (name: string, value: string | number, tip: string) => `<span data-tip="${tip}">${icon(name)}${value}</span>`;
const number = (value: number) => (value < 10 ? value.toFixed(1) : String(Math.round(value)));
const measured = (rate: number | null, what: string) =>
  `<span class="rate" data-tip="${what} actually done over the last 10 seconds">now <b>${rate === null ? '–' : number(rate)}</b>/s</span>`;

/** The changing numbers of the selection panel: the structure's own, and its unit's. */
function liveNumbers(data: GameData, game: Game, slot: Slot, rate: number | null): [string, string] {
  const s = game.sides[0];
  const f = data.factions[s.faction];
  const t = structureAt(game, 0, slot.group, slot.index);
  if (!t) return ['', ''];
  const hp = stat('fortified', `${Math.ceil(t.hp)}/${Math.round(t.maxHp)}`, 'Building health');
  if (t.kind === 'spawner') {
    const def = f.spawners[t.type];
    const up = (id: string) => (t.upgrades[id] ?? 0) * f.spawnerUpgrades[id].value;
    const u = unitStats(data, s, { type: def.unit, level: t.level, perks: t.perks, promoted: false, research: t.research });
    const interval = def.spawnInterval / (1 + up('spawnSpeed'));
    const next = data.rules.veterancy.levels[t.level - 1];
    const wait = Math.max(0, interval - t.timer / (def.spawnInterval / interval)).toFixed(0);
    const heal = u.abilities.heal;
    const perSecond = heal ? (heal.amount * heal.targets) / heal.interval : (u.attack * (1 + u.crit * (u.critMult - 1))) / u.attackInterval;
    const percent = (v: number) => `${Math.round(v * 100)}%`;
    const building = [
      hp,
      stat('spawnSpeed', `${interval.toFixed(1)}s (${wait}s)`, 'Training time (next unit in)'),
      stat('twin', percent(up('twin')), 'Chance to train two'),
      stat('promote', percent(up('promote')), 'Chance of a promoted unit'),
      next ? stat('levelXp', `${Math.floor(t.xp)}/${next}`, 'Experience to the next level') : '',
    ];
    const unit = [
      `<span class="dps" data-tip="${heal ? 'Healing' : 'Damage'} per second of one unit, before armour">${heal ? 'HPS' : 'DPS'} <b>${number(perSecond)}</b></span>`,
      stat('hp', Math.round(u.hp), 'Unit health'),
      heal ? '' : stat(u.def.attackType, number(u.attack), `Attack (${u.def.attackType})`),
      stat(u.def.armorType, '', `${u.def.armorType} armor`),
      heal ? '' : stat('attackSpeed', `${u.attackInterval.toFixed(2)}s`, 'Time between attacks'),
      heal ? `<span class="healing">heals <b>${number(heal.amount)}</b> HP every <b>${heal.interval.toFixed(2)}s</b>, ${heal.targets > 1 ? `${heal.targets} allies` : '1 ally'}</span>` : '',
      stat('range', Math.round(u.range), 'Range'),
      stat('speed', Math.round(u.speed), 'Walking speed'),
      u.dodge ? stat('dodge', percent(u.dodge), 'Dodge chance') : '',
      u.crit ? stat('crit', percent(u.crit), 'Critical hit chance') : '',
      u.regen ? stat('regen', number(u.regen), 'Health regained per second') : '',
      u.abilities.splash ? stat('splash', Math.round(u.abilities.splash.radius), 'Splash radius') : '',
      measured(rate, `${heal ? 'Healing' : 'Damage'} by all units from this building,`),
    ];
    return [building.join(' '), unit.join(' ')];
  }
  if (t.kind === 'tower' || t.kind === 'keep') {
    const d = defenseStats(data, game, t);
    const targets = d.targets ?? 1;
    const chip = (name: string, value: string, label: string) => `<span class="chip">${icon(name)}<b>${value}</b> ${label}</span>`;
    return [
      [
        `<span class="chip dps" data-tip="Damage per second with every target in range, before armour">DPS <b>${number((d.attack * targets) / d.attackInterval)}</b></span>`,
        chip('hp', `${Math.ceil(t.hp)}/${Math.round(t.maxHp)}`, 'HP'),
        chip(d.attackType, d.attack.toFixed(1), `${d.attackType} damage`),
        chip('attackSpeed', `${d.attackInterval.toFixed(2)}s`, 'per shot'),
        chip('range', String(Math.round(d.range)), 'range'),
        chip('targets', String(targets), targets > 1 ? 'targets' : 'target'),
        chip('thorns', `${Math.round(d.thorns * 100)}%`, 'thorns'),
        chip('ward', `${Math.round(d.ward * 100)}%`, 'less ranged damage'),
        t.kind === 'tower' && data.rules.veterancy.towerLevels[t.level - 1]
          ? chip('levelXp', `${Math.floor(t.xp)}/${data.rules.veterancy.towerLevels[t.level - 1]}`, 'EXP')
          : '',
        measured(rate, 'Damage'),
      ].join(''),
      '',
    ];
  }
  if (t.kind === 'mine') return [`${icon('income')}+${(f.goldMine.income + (t.upgrades.income ?? 0) * f.goldMine.upgrades.income.value).toFixed(1)}/s`, ''];
  const bonus = (id: string) => (t.upgrades[id] ?? 0) * f.lodge.upgrades[id].value;
  const worker = data.factions[s.faction].units[f.lodge.unit];
  const where = f.lodge.deposits
    .map((d) => `${d.name} ${game.units.filter((u) => u.side === 0 && u.gather?.phase !== 'wait' && u.gather?.deposit === d.id).length}/${d.limit}`)
    .join(' · ');
  const waiting = game.units.filter((u) => u.home === t.id && u.gather?.phase === 'wait').length;
  const idle = waiting ? ` · ${waiting} waiting at the lodge` : '';
  const chips = [
    hp,
    stat('count', game.units.filter((u) => u.home === t.id).length, 'Gatherers'),
    stat('hp', Math.round(worker.hp * (1 + bonus('hp'))), 'Gatherer health'),
    stat('carry', `+${Math.round(bonus('carry') / f.lodge.carry * 100)}%`, 'Crystals per load, above the base'),
    stat('speed', Math.round(worker.speed * (1 + bonus('speed'))), 'Walking speed'),
    t.timer > 0 ? stat('spawnSpeed', `${(Math.max(0, data.rules.gatherer.respawn - t.timer) / (1 + bonus('respawn'))).toFixed(0)}s`, 'Next gatherer in') : '',
  ];
  return [`${chips.join(' ')}<br>${where}${idle}`, ''];
}

type Totals = Record<'unitDamage' | 'unitHealing', Record<string, number>>;

export class Hud {
  private keepHp = [0, 0];
  /** Whether any army has crossed the middle yet. */
  private engaged = false;
  private hitUntil = [0, 0];
  /** Damage and healing totals of both sides, once a second for the last minute. */
  private history: { time: number; sides: Totals[] }[] = [];
  private signature = '';
  /** Recent output totals per structure, for the measured rate. */
  private samples = new Map<number, [time: number, total: number][]>();
  private lastFront = 0.5;
  private trend = 0;

  constructor(private data: GameData) {}

  reset() {
    this.signature = '';
    this.samples.clear();
    this.history = [];
    this.keepHp = [0, 0];
    this.engaged = false;
    this.hitUntil = [0, 0];
    this.lastFront = 0.5;
    this.trend = 0;
  }

  update(game: Game, selected: Slot | null, placing: Placing) {
    const s = game.sides[0];
    const f = this.data.factions[s.faction];
    const income = this.data.rules.keepIncome + s.mines.reduce((n, m) => n + (m ? f.goldMine.income + (m.upgrades.income ?? 0) * f.goldMine.upgrades.income.value : 0), 0);
    $('gold').textContent = String(Math.floor(s.gold));
    $('income').textContent = `+${income.toFixed(income % 1 ? 1 : 0)}/s`;
    $('crystals').textContent = String(Math.floor(s.crystals));
    $('army').textContent = `${armySize(game, 0)}/${this.data.rules.unitCap}`;
    const soon = this.data.invasion.start - game.time;
    $('time').textContent = clock(game.time);
    $('storm').textContent = !game.wave && soon < this.data.invasion.warning ? `Invasion in ${Math.ceil(soon)}s` : '';
    this.invasion(game);
    this.frontLine(game);
    this.sample(game);
    this.report(game);
    this.panel(game, selected);

    const { max } = this.data.rules.meter;
    const powers = [...document.querySelectorAll<HTMLElement>('#actions .power')];
    let any = false;
    for (const button of powers) {
      const id = button.dataset.power!;
      const wait = Math.ceil((s.powerReadyAt[id] ?? 0) - game.time);
      const ready = quote(this.data, game, 0, { type: 'power', power: id, x: 0, y: 0 }).ok;
      any ||= ready;
      button.classList.toggle('off', !ready);
      button.classList.toggle('ready', ready);
      cooldown(button, wait);
      const label = `${f.powers[id].cost}`;
      const small = button.querySelector('small')!;
      if (small.textContent !== label) small.textContent = label;
    }
    $('meterText').textContent = `${Math.floor(s.meter)} / ${max}`;
    $('meterFill').parentElement!.classList.toggle('full', any);
    $('meterFill').style.width = `${(s.meter / max) * 100}%`;
    for (const button of document.querySelectorAll<HTMLElement>('#actions .stance')) {
      const active = button.dataset.stance === s.stance;
      button.classList.toggle('active', active);
      button.classList.toggle('off', !active && game.time < s.stanceReadyAt);
      cooldown(button, active ? 0 : Math.ceil(s.stanceReadyAt - game.time));
    }
    const merc = document.querySelector<HTMLElement>('#actions .merc')!;
    const squad = f.mercenaries;
    const hire = mercenaryPrice(this.data, s);
    merc.classList.toggle('off', !quote(this.data, game, 0, { type: 'mercenaries' }).ok);
    cooldown(merc, Math.ceil((s.mercenariesReadyAt ?? 0) - game.time));
    const tip = `${squad.name}: ${squad.text}.\nCosts ${hire} gold, ready again after ${squad.cooldown}s.`;
    if (merc.dataset.tip !== tip) merc.dataset.tip = tip;
    const gold = merc.querySelector('small')!;
    if (gold.textContent !== `${hire}g`) gold.textContent = `${hire}g`;
    // With an empty slot selected, only what fits there is offered.
    const only = selected && selected.group !== 'keep' && !structureAt(game, 0, selected.group, selected.index) ? selected.group : null;
    for (const card of document.querySelectorAll<HTMLElement>('#build .card')) {
      const def = buildCards(this.data, s.faction).find((c) => c.id === card.dataset.card)!;
      const cost = buildCost(this.data, s, def.group, def.id);
      const label = price(cost);
      const shown = card.querySelector('small')!;
      if (card.dataset.price !== label) {
        card.dataset.price = label;
        shown.innerHTML = label;
      }
      const room = (def.group === 'plot' ? s.plots : def.group === 'mine' ? s.mines : s.towers).includes(null);
      card.classList.toggle('off', !room || s.gold < cost.gold || s.crystals < cost.crystals);
      card.classList.toggle('active', placing?.id === def.id);
      card.hidden = only !== null && def.group !== only;
    }
    for (const button of document.querySelectorAll<HTMLElement>('#panel .cmd')) {
      button.classList.toggle('off', !quote(this.data, game, 0, JSON.parse(button.dataset.cmd!)).ok);
    }
  }

  /** Rebuilds the panel only when its content changes, so clicks are never swallowed. */
  private panel(game: Game, selected: Slot | null) {
    const t = selected && structureAt(game, 0, selected.group, selected.index);
    const signature = JSON.stringify([selected, t && [t.id, t.type, t.level, t.perks, t.upgrades, t.research, t.focus]]);
    if (signature !== this.signature) {
      this.signature = signature;
      $('panel').innerHTML = panelContent(this.data, game, selected);
    }
    if (!selected) return;
    const numbers = liveNumbers(this.data, game, selected, t ? this.rate(t.id) : null);
    ['live', 'liveUnit'].forEach((id, i) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = numbers[i];
    });
  }

  /** Which units did the most damage and healing in the last minute. */
  private report(game: Game) {
    const last = this.history[this.history.length - 1];
    if (!last || game.time - last.time >= 1) {
      this.history.push({ time: game.time, sides: game.sides.map((s) => ({ unitDamage: { ...s.stats.unitDamage }, unitHealing: { ...s.stats.unitHealing } })) });
      while (this.history[0].time < game.time - 60) this.history.shift();
    }
    const box = $('report');
    if (box.hidden) return;
    const f = this.data.factions[game.sides[0].faction];
    const name = (id: string) => (id === 'keep' ? f.keep.name : id === 'rain' ? f.powers.rain.name : (f.units[id] ?? f.towers[id])?.name ?? id);
    const from = this.history[0];
    const table = (what: keyof Totals, title: string) => {
      const gained = (side: number, id: string) => (game.sides[side].stats[what][id] ?? 0) - (from.sides[side][what][id] ?? 0);
      const rows = [...new Set(game.sides.flatMap((s) => Object.keys(s.stats[what])))]
        .map((id) => ({ id, you: gained(0, id), foe: gained(1, id) }))
        .filter((row) => row.you >= 0.5 || row.foe >= 0.5)
        .sort((a, b) => b.you - a.you || b.foe - a.foe);
      const top = Math.max(1, ...rows.flatMap((row) => [row.you, row.foe]));
      const cell = (value: number, side: string) => `<td><i class="${side}" style="width:${(value / top) * 100}%"></i><span>${Math.round(value)}</span></td>`;
      return (
        `<table><tr><th>${title}</th><th>You</th><th>Enemy</th></tr>` +
        (rows.map((row) => `<tr><td>${name(row.id)}</td>${cell(row.you, 'you')}${cell(row.foe, 'foe')}</tr>`).join('') || '<tr><td>Nothing yet</td></tr>') +
        `</table>`
      );
    };
    const html = `<b>Last ${Math.round(Math.min(60, game.time - from.time))} seconds</b>${table('unitDamage', 'Damage')}${table('unitHealing', 'Healing')}`;
    if (box.innerHTML !== html) box.innerHTML = html;
  }

  private sample(game: Game) {
    const s = game.sides[0];
    for (const b of [s.keep, ...s.plots, ...s.towers]) {
      if (!b) continue;
      const list = this.samples.get(b.id) ?? [];
      if (list.length && game.time - list[list.length - 1][0] < 0.5) continue;
      list.push([game.time, b.output]);
      while (list[0][0] < game.time - 10) list.shift();
      this.samples.set(b.id, list);
    }
  }

  private rate(id: number): number | null {
    const list = this.samples.get(id);
    if (!list || list.length < 2) return null;
    const [from, to] = [list[0], list[list.length - 1]];
    return (to[1] - from[1]) / (to[0] - from[0]);
  }

  /** The tug-of-war bar: where the two armies meet, and which way that is moving. */
  private frontLine(game: Game) {
    const field = this.data.rules.field;
    const reach = (side: 0 | 1) => {
      const xs = game.units.filter((u) => u.side === side && !isCivilian(u)).map((u) => u.x).sort((a, b) => (side === 0 ? b - a : a - b));
      // The third unit, so that a single straggler does not move the bar.
      return xs.length ? xs[Math.min(2, xs.length - 1)] : null;
    };
    const left = reach(0);
    const right = reach(1);
    // The bar rests in the middle until an army has crossed it.
    const half = field.width / 2;
    this.engaged ||= game.units.some((u) => !isCivilian(u) && (u.side === 0 ? u.x > half : u.side === 1 && u.x < half));
    const x = !this.engaged ? half : left !== null && right !== null ? (left + right) / 2 : (left ?? right ?? half);
    const target = Math.max(0, Math.min(1, (x - field.keepX) / (field.width - 2 * field.keepX)));
    const before = this.lastFront;
    this.lastFront += (target - this.lastFront) * 0.04;
    this.trend = this.trend * 0.97 + (this.lastFront - before) * 0.03;
    $('frontFill').style.width = `${this.lastFront * 100}%`;
    $('frontMark').style.left = `${this.lastFront * 100}%`;
    const monsters = game.units.filter((u) => u.side === 2).map((u) => u.x);
    const share = (at: number) => Math.max(0, Math.min(1, (at - field.keepX) / (field.width - 2 * field.keepX)));
    const invaded = game.wave > 0 && monsters.length > 0;
    const horde = $('frontHorde');
    horde.dataset.claim = game.claim ? String(game.claim.side) : '';
    horde.hidden = !invaded;
    $('frontMark').hidden = invaded;
    if (invaded) {
      const from = share(Math.min(...monsters) - 15);
      const to = share(Math.max(...monsters) + 15);
      horde.style.left = `${from * 100}%`;
      horde.style.width = `${(to - from) * 100}%`;
      $('frontFill').style.width = `${from * 100}%`;
    }
    $('frontMark').textContent = this.trend > 0.00004 ? '▶' : this.trend < -0.00004 ? '◀' : '◆';
    for (const side of [0, 1] as const) {
      const keep = game.sides[side].keep;
      const share = Math.max(0, keep.hp / keep.maxHp);
      $(`keep${side}`).textContent = `${Math.ceil(share * 100)}%`;
      $(`keepFill${side}`).style.width = `${share * 100}%`;
      if (keep.hp < this.keepHp[side]) this.hitUntil[side] = game.time + 1.5;
      this.keepHp[side] = keep.hp;
      $(`keepBox${side}`).classList.toggle('hit', game.time < this.hitUntil[side]);
    }
  }

  /** How strong the monsters are, both claim bars, and who commands them. */
  private invasion(game: Game) {
    const inv = this.data.invasion;
    const box = $('invasion');
    box.hidden = !game.wave;
    if (!game.wave) return;
    const times = (growth: number) => (growth ** (game.level - 1) * game.monsterStrength).toFixed(1);
    const breaks = Math.max(0, Math.ceil(inv.start + inv.overrun.after - game.time));
    $('invasionLevel').textContent = `INVASION LEVEL ${game.level}${game.overrun ? '' : ` · rift breaks in ${clock(breaks)}`}`;
    $('invasionPower').innerHTML = `${icon('hp')}×${times(inv.growth.hp)} ${icon('attack')}×${times(inv.growth.attack)}`;
    for (const side of [0, 1] as const) {
      const points = game.claimPoints[side];
      const goal = claimGoal(this.data, game);
      $(`claim${side}`).style.width = `${(points / goal) * 100}%`;
      $(`points${side}`).textContent = `${Math.floor(points)}/${goal}`;
    }
    const claim = game.claim;
    const owner = claim?.side === 0 ? 'YOUR' : "THE ENEMY'S";
    const text = game.overrun ? 'THE RIFT IS OPEN · hold out' : !claim ? (game.marching ? 'They march! Kill them with your units to claim them' : 'Claim them with your units before they march') : `${owner} HORDE · new monsters in`;
    // There is nothing to fill until the wild monsters are back.
    for (const bar of box.querySelectorAll<HTMLElement>('.claim')) bar.hidden = !!claim || game.overrun;
    $('claimState').textContent = text;
    const timer = $('claimTimer');
    // Counts down to the next monsters, or to the march of the ones waiting.
    const seconds = Math.max(0, Math.ceil((claim ? claim.until : game.contestAt + inv.marchAfter) - game.time));
    timer.hidden = game.overrun || (!claim && seconds === 0);
    if (!timer.hidden) {
      timer.textContent = clock(seconds);
      timer.classList.toggle('urgent', seconds <= 10);
    }
    box.dataset.claim = claim ? String(claim.side) : '';
  }

  /** A short suggestion for new players during the early game. */
  tip(game: Game): string {
    const s = game.sides[0];
    if ([...s.plots, ...s.towers].some((b) => b && pendingPerks(this.data, game, b))) return 'Level up! Click the building marked "!"';
    if (game.time > 600) return '';
    const spawners = s.plots.filter((b) => b?.kind === 'spawner').length;
    if (!s.mines.some(Boolean)) return 'M: build a Gold Mine';
    if (spawners < 3) return '1-8: build your army · ?: what beats what';
    if (s.meter >= 250) return 'Press R to call reinforcements';
    if (game.time > 120 && !s.plots.some((b) => b?.kind === 'lodge')) return 'G: gather crystals';
    if (game.time > 240 && !s.towers.some(Boolean)) return 'T / Y: build towers';
    return '';
  }

}
