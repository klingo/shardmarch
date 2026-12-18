import type { Cost, GameData, UpgradeDef } from '../data/types';
import { buildingSprite } from '../render/buildings';
import type { Slot } from '../render/renderer';
import { type Command, maxLodges, pendingPerks, quote, structureAt, upgradesFor } from '../sim/commands';
import { defenseStats, unitStats } from '../sim/stats';
import { armySize } from '../sim/step';
import type { Game, Structure } from '../sim/types';
import { spawnerTip, towerTip, unitTip } from './info';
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
}

export function buildCards(data: GameData, factionId: string): Card[] {
  const f = data.factions[factionId];
  const spawners = Object.entries(f.spawners).map(([id, b], i): Card => ({
    id, group: 'plot', name: b.name, sprite: b.sprite, cost: b, key: String(i + 1), tip: spawnerTip(data, f, id),
  }));
  const towerKeys = ['T', 'Y', 'U', 'I'];
  return [
    ...spawners,
    { id: 'lodge', group: 'plot', name: f.lodge.name, sprite: f.lodge.sprite, cost: f.lodge, key: 'G',
      tip: `${f.lodge.name}: uses a building plot. Its ${f.lodge.gatherers} gatherers collect crystals, which pay for advanced research and buildings.` },
    { id: 'mine', group: 'mine', name: f.goldMine.name, sprite: f.goldMine.sprite, cost: f.goldMine, key: 'M',
      tip: `${f.goldMine.name}: +${f.goldMine.income} gold per second. Built behind your keep, where nothing can reach it.` },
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

export function fillActions(data: GameData, factionId: string) {
  const stances: [string, string, string, string][] = [
    ['advance', 'Advance', 'Z', 'March on the enemy at normal pace.'],
    ['hold', 'Hold', 'X', 'Gather at your towers and defend.'],
    ['charge', 'Charge', 'C', `March ${Math.round((data.rules.stance.chargeSpeed - 1) * 100)}% faster, but take ${Math.round((data.rules.stance.chargeDamageTaken - 1) * 100)}% more damage.`],
  ];
  const powers = Object.entries(data.factions[factionId].powers);
  $('actions').innerHTML =
    `<div class="row">${stances
      .map(([stance, name, key, tip]) => `<button class="stance cmd" data-stance="${stance}" data-cmd="${esc(JSON.stringify({ type: 'stance', stance }))}" data-tip="${esc(tip)}">${name}<b>${key}</b></button>`)
      .join('')}</div>` +
    `<div class="meter" data-tip="Commander meter: fills as your army defeats enemies."><div id="meterFill"></div><span id="meterText"></span></div>` +
    `<div class="row">${powers
      .map(([id, p], i) => `<button class="power" data-power="${id}" data-tip="${esc(`${p.name} (${p.cost}): ${p.text}`)}">${p.name}<b>${'QWE'[i] ?? ''}</b></button>`)
      .join('')}</div>`;
}

const levels = (have: number, max: number) => `<em>${'■'.repeat(have)}${'□'.repeat(Math.max(0, max - have))}</em>`;

function upgradeButtons(data: GameData, game: Game, slot: Slot, s: Structure): string {
  return Object.entries(upgradesFor(data, game, s))
    .map(([upgrade, def]: [string, UpgradeDef]) => {
      const level = s.upgrades[upgrade] ?? 0;
      const cost = level < def.levels ? { gold: def.gold[level], crystals: def.crystals[level] } : undefined;
      return commandButton({ type: 'upgrade', group: slot.group, index: slot.index, upgrade }, `${def.name} ${levels(level, def.levels)}`, def.text, cost);
    })
    .join('');
}

function researchButtons(data: GameData, game: Game, unit: string): string {
  const s = game.sides[0];
  const f = data.factions[s.faction];
  return (f.research.units[unit] ?? [])
    .map((track) => {
      const def = f.research.tracks[track];
      const level = s.research[`${unit}.${track}`] ?? 0;
      const max = f.research.cost.gold.length;
      const cost = level < max ? { gold: f.research.cost.gold[level], crystals: f.research.cost.crystals[level] } : undefined;
      return commandButton({ type: 'research', unit, track }, `${def.name} ${levels(level, max)}`, `${def.text} for all your ${f.units[unit].name}s.`, cost);
    })
    .join('');
}

const demolish = (data: GameData, slot: Slot) =>
  commandButton(
    { type: 'demolish', group: slot.group as 'plot', index: slot.index },
    'Demolish',
    `Returns ${Math.round(data.rules.demolishRefund * 100)}% of what was spent, less for damage.`,
    undefined,
    'danger',
  );

/** Content of the selection panel. Returns the markup and a list of live numbers. */
function panelContent(data: GameData, game: Game, slot: Slot | null): string {
  const s = game.sides[0];
  const f = data.factions[s.faction];
  if (!slot) {
    return `<p class="hint">Click a building, tower or your keep to upgrade it. Pick a card on the left (or press its key), then click a highlighted plot. Hold Shift to place several.</p>`;
  }
  const target = structureAt(game, 0, slot.group, slot.index);
  if (!target) {
    const names = { plot: 'building plot', mine: 'mine plot', tower: 'tower plot', keep: 'keep' };
    return `<h3>Empty ${names[slot.group]}</h3><p class="hint">Pick a card on the left to build here.</p>`;
  }
  const head = (title: string, sub: string) => `<h3>${title} <small>${sub}</small></h3><div class="live" id="live"></div>`;

  if (target.kind === 'spawner') {
    const def = f.spawners[target.type];
    const perks = pendingPerks(data, game, target);
    const chosen = target.perks.map((p) => f.perks[p].name).join(', ');
    return (
      head(def.name, `level ${target.level}${chosen ? ` · ${chosen}` : ''}`) +
      (perks
        ? `<h4>Level up! Choose one</h4><div class="grid perks">${perks
            .map((perk) => commandButton({ type: 'perk', plot: slot.index, perk }, f.perks[perk].name, f.perks[perk].text, undefined, 'perk'))
            .join('')}</div>`
        : '') +
      `<h4>Building</h4><div class="grid">${upgradeButtons(data, game, slot, target)}${demolish(data, slot)}</div>` +
      `<h4 data-tip="${esc(unitTip(data, f, def.unit))}">${f.units[def.unit].name} research</h4><div class="grid">${researchButtons(data, game, def.unit)}</div>`
    );
  }
  if (target.kind === 'lodge') {
    const order = f.lodge.deposits.map((d) => `${d.name} (${d.limit})`).join(', then ');
    return (
      head(f.lodge.name, 'crystals') +
      `<p class="hint">Gatherers fill the ${order}. At most ${maxLodges(f.lodge)} lodges.</p>` +
      `<h4>Upgrades</h4><div class="grid">${upgradeButtons(data, game, slot, target)}${demolish(data, slot)}</div>`
    );
  }
  if (target.kind === 'mine') {
    return head(f.goldMine.name, 'safe behind your keep') + `<div class="grid">${upgradeButtons(data, game, slot, target)}${demolish(data, slot)}</div>`;
  }
  const isKeep = target.kind === 'keep';
  const def = isKeep ? f.keep : f.towers[target.type];
  return (
    head(def.name, isKeep ? 'lose it and the match is over' : `${f.towers[target.type].attackType} damage`) +
    `<div class="grid">${upgradeButtons(data, game, slot, target)}${isKeep ? '' : demolish(data, slot)}</div>`
  );
}

function liveNumbers(data: GameData, game: Game, slot: Slot): string {
  const s = game.sides[0];
  const f = data.factions[s.faction];
  const t = structureAt(game, 0, slot.group, slot.index);
  if (!t) return '';
  const hp = `HP ${Math.ceil(t.hp)} / ${Math.round(t.maxHp)}`;
  if (t.kind === 'spawner') {
    const def = f.spawners[t.type];
    const u = unitStats(data, s, { type: def.unit, level: t.level, perks: t.perks, promoted: false });
    const interval = def.spawnInterval / (1 + (t.upgrades.spawnSpeed ?? 0) * f.spawnerUpgrades.spawnSpeed.value);
    const next = data.rules.veterancy.levels[t.level - 1];
    return `${hp} · trains every ${interval.toFixed(1)}s · next in ${Math.max(0, interval - t.timer / (def.spawnInterval / interval)).toFixed(0)}s<br>Unit: ${Math.round(u.hp)} HP, ${u.attack.toFixed(1)} attack, ${Math.round(u.range)} range · EXP ${next ? `${Math.floor(t.xp)} / ${next}` : 'max'}`;
  }
  if (t.kind === 'tower' || t.kind === 'keep') {
    const d = defenseStats(data, game, t);
    return `${hp} · ${d.attack.toFixed(1)} damage every ${d.attackInterval.toFixed(1)}s · range ${Math.round(d.range)}${d.thorns ? ` · thorns ${Math.round(d.thorns * 100)}%` : ''}`;
  }
  if (t.kind === 'mine') return `+${(f.goldMine.income + (t.upgrades.income ?? 0) * f.goldMine.upgrades.income.value).toFixed(1)} gold per second`;
  const where = f.lodge.deposits
    .map((d) => `${d.name} ${game.units.filter((u) => u.side === 0 && u.gather?.deposit === d.id).length}/${d.limit}`)
    .join(' · ');
  return `${hp} · ${game.units.filter((u) => u.home === t.id).length} gatherers in this lodge<br>All lodges: ${where}`;
}

export class Hud {
  private signature = '';
  private lastFront = 0.5;
  private trend = 0;

  constructor(private data: GameData) {}

  reset() {
    this.signature = '';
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
    const storm = this.data.rules.pacing.shardstormStart - game.time;
    $('time').textContent = clock(game.time);
    $('storm').textContent = storm <= 0 ? 'SHARDSTORM!' : storm < 90 ? `Shardstorm in ${Math.ceil(storm)}s` : '';
    this.frontLine(game);
    this.panel(game, selected);

    const stats = $('meterText');
    const full = s.meter >= this.data.rules.meter.max;
    stats.textContent = full ? '★ POWER READY ★' : `${Math.floor(s.meter)} / ${this.data.rules.meter.max}`;
    $('meterFill').parentElement!.classList.toggle('full', full);
    $('meterFill').style.width = `${(s.meter / this.data.rules.meter.max) * 100}%`;
    for (const button of document.querySelectorAll<HTMLElement>('#actions .power')) {
      button.classList.toggle('off', s.meter < f.powers[button.dataset.power!].cost);
      button.classList.toggle('ready', full);
    }
    for (const button of document.querySelectorAll<HTMLElement>('#actions .stance')) {
      const active = button.dataset.stance === s.stance;
      button.classList.toggle('active', active);
      button.classList.toggle('off', !active && game.time < s.stanceReadyAt);
    }
    // With an empty slot selected, only what fits there is offered.
    const only = selected && selected.group !== 'keep' && !structureAt(game, 0, selected.group, selected.index) ? selected.group : null;
    for (const card of document.querySelectorAll<HTMLElement>('#build .card')) {
      const def = buildCards(this.data, s.faction).find((c) => c.id === card.dataset.card)!;
      const room = (def.group === 'plot' ? s.plots : def.group === 'mine' ? s.mines : s.towers).includes(null);
      card.classList.toggle('off', !room || s.gold < def.cost.gold || s.crystals < def.cost.crystals);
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
    const s = game.sides[0];
    const signature = JSON.stringify([selected, t && [t.id, t.type, t.level, t.perks, t.upgrades], s.researchVersion]);
    if (signature !== this.signature) {
      this.signature = signature;
      $('panel').innerHTML = panelContent(this.data, game, selected);
    }
    const live = document.getElementById('live');
    if (live && selected) live.innerHTML = liveNumbers(this.data, game, selected);
  }

  /** The tug-of-war bar: where the two armies meet, and which way that is moving. */
  private frontLine(game: Game) {
    const field = this.data.rules.field;
    const reach = (side: 0 | 1) => {
      const xs = game.units.filter((u) => u.side === side && !u.gather).map((u) => u.x).sort((a, b) => (side === 0 ? b - a : a - b));
      // The third unit, so that a single straggler does not move the bar.
      return xs.length ? xs[Math.min(2, xs.length - 1)] : null;
    };
    const left = reach(0);
    const right = reach(1);
    const x = left !== null && right !== null ? (left + right) / 2 : (left ?? right ?? field.width / 2);
    const target = Math.max(0, Math.min(1, (x - field.keepX) / (field.width - 2 * field.keepX)));
    const before = this.lastFront;
    this.lastFront += (target - this.lastFront) * 0.04;
    this.trend = this.trend * 0.97 + (this.lastFront - before) * 0.03;
    $('frontFill').style.width = `${this.lastFront * 100}%`;
    $('frontMark').style.left = `${this.lastFront * 100}%`;
    $('frontMark').textContent = this.trend > 0.00004 ? '▶' : this.trend < -0.00004 ? '◀' : '◆';
    for (const side of [0, 1] as const) {
      const keep = game.sides[side].keep;
      $(`keep${side}`).textContent = `${Math.max(0, Math.ceil((keep.hp / keep.maxHp) * 100))}%`;
    }
  }

  /** A short suggestion for new players during the early game. */
  tip(game: Game): string {
    const s = game.sides[0];
    if (s.plots.some((b) => b && pendingPerks(this.data, game, b))) return 'A building levelled up: click the one marked "!" and choose a perk.';
    if (game.time > 600) return '';
    const spawners = s.plots.filter((b) => b?.kind === 'spawner').length;
    if (!s.mines.some(Boolean)) return 'Press M, then click a plot behind your keep: a Gold Mine pays for everything else.';
    if (spawners < 3) return 'Press 1 to 8 and click the dashed plots to build your army. Hover a card to see what its unit beats.';
    if (s.meter >= 100) return 'Your commander meter is full: press Q, then click the enemy army.';
    if (game.time > 120 && !s.plots.some((b) => b?.kind === 'lodge')) return 'A Gatherer Lodge (G) collects crystals for advanced research, Golems and Gryphons.';
    if (game.time > 240 && !s.towers.some(Boolean)) return 'Towers (T or Y) guard your border.';
    return '';
  }

}
