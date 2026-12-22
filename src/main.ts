import { crystalUnsafe } from './sim/danger';
import { buildingSprite } from './render/buildings';
import './ui/style.css';
import { createBrain, type Difficulty } from './ai';
import type { Brain } from './ai/brain';
import { audioSettings, type Effect, play, startAudio } from './audio/synth';
import { loadGameData } from './data/browser';
import { Renderer, type Slot, type View } from './render/renderer';
import { type Command, freeTowerSlot, mercenaryPrice, quote } from './sim/commands';
import { type MatchLog, record } from './replay';
import { createGame } from './sim/create';
import { step } from './sim/step';
import type { Game } from './sim/types';
import { guide, unitCard } from './ui/guide';
import { buildCards, fillActions, fillBuildBar, Hud, type Placing, powerOrder } from './ui/hud';
import { icon } from './ui/icons';
import { ACHIEVEMENTS, clock, earned, load, recordMatch, save, unlock } from './ui/records';

const data = loadGameData();
const saved = load();
audioSettings.sound = saved.sound;
audioSettings.music = saved.music;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('field');
const minimap = $<HTMLCanvasElement>('minimap');
const renderer = new Renderer(canvas, data);
const hud = new Hud(data);
const factionIds = Object.keys(data.factions);
let factionId = factionIds[0];
let foeFactionId = factionIds[0];
let faction = data.factions[factionId];

let game: Game;
let brain: Brain;
let log: MatchLog | undefined;
let difficulty: Difficulty = 'normal';
let nextThink = 0;
let running = false;
let paused = false;
let speed = 1;
let pending = 0;
let lastFrame = performance.now();
let selected: Slot | null = null;
let hover: Slot | null = null;
let placing: Placing = null;
let aiming: string | null = null;
let mouse = { x: -1, y: -1, inside: false };
let drag: { x: number; camera: number; moved: boolean } | null = null;
let minimapDrag = false;
const keys = new Set<string>();

const INVASION_CHOICES = [10, 15, 20, 25];
/** How long a match may still run once the invasion has begun. */
const afterInvasion = data.rules.pacing.hardEnd - data.invasion.start;

function setInvasion(minutes: number) {
  saved.invasionAfter = INVASION_CHOICES.includes(minutes) ? minutes : 15;
  data.invasion.start = saved.invasionAfter * 60;
  data.rules.pacing.hardEnd = data.invasion.start + afterInvasion;
}
setInvasion(saved.invasionAfter);

function start(chosen: Difficulty) {
  difficulty = chosen;
  const seed = Math.floor(Math.random() * 1e9);
  faction = data.factions[factionId];
  game = createGame(data, { seed, factions: [factionId, foeFactionId], difficulty: chosen });
  brain = createBrain(data, chosen, seed + 1);
  log = {
    build: __BUILD__, difficulty: chosen, seed, faction: factionId, foe: foeFactionId,
    invasionStart: data.invasion.start, hardEnd: data.rules.pacing.hardEnd, ticks: 0, commands: [],
  };
  nextThink = 1;
  pending = 0;
  paused = false;
  speed = 1;
  selected = placing = aiming = null;
  warned = false;
  wasCut = wasFull = false;
  cutWarnedAt = -60;
  idleSince = Infinity;
  idleWarnedAt = -999;
  $('alert').hidden = true;
  renderer.reset();
  hud.reset();
  fillBuildBar(data, factionId, faction.teamColors.left);
  fillActions(data, factionId);
  $('overlay').hidden = true;
  running = true;
  renderer.resize();
  updateControls();
  startAudio();
}

// Commands -------------------------------------------------------------------

const SOUNDS: Partial<Record<Command['type'], Effect>> = {
  build: 'build', mine: 'build', tower: 'build', upgrade: 'levelup', research: 'levelup', perk: 'levelup',
  stance: 'horn', demolish: 'destroyed',
};

function issue(command: Command): boolean {
  if (!running) return false;
  const result = quote(data, game, 0, command);
  if (!result.ok) {
    if (result.reason !== 'Already active') {
      toast(result.reason!);
      play('deny');
    }
    return false;
  }
  record(log!, data, game, 0, command);
  const sound = SOUNDS[command.type];
  if (sound) play(sound);
  // The next step clears the events, so a cast power is shown right away.
  if (command.type === 'power') showPower(game.events.length - 1);
  return true;
}

function showPower(from: number) {
  for (const e of game.events.slice(from)) {
    if (e.type !== 'power') continue;
    renderer.addEvents([e]);
    play(e.kind === 'reinforce' ? 'horn' : (e.kind as Effect));
  }
}

let toastTimer = 0;
function toast(message: string) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => $('toast').classList.remove('show'), 2200);
}

function placeAt(slot: Slot, what: NonNullable<Placing>): boolean {
  if (slot.group !== what.group) return false;
  const command: Command =
    what.group === 'plot' ? { type: 'build', plot: slot.index, building: what.id }
    : what.group === 'mine' ? { type: 'mine', slot: slot.index }
    : { type: 'tower', slot: slot.index, tower: what.id };
  return issue(command);
}

const quoteSlotFree = (slot: Slot) => {
  const side = game.sides[0];
  return slot.group !== 'keep' && (slot.group === 'plot' ? side.plots : slot.group === 'mine' ? side.mines : side.towers)[slot.index] === null;
};

function chooseCard(id: string, keepPlacing = false) {
  const card = buildCards(data, factionId).find((c) => c.id === id);
  if (!card || !running) return;
  aiming = null;
  const side = game.sides[0];
  const list = card.group === 'plot' ? side.plots : card.group === 'mine' ? side.mines : side.towers;
  // An empty slot that is already selected is built on straight away.
  if (selected?.group === card.group && list[selected.index] === null && !keepPlacing) {
    placeAt(selected, card);
    return;
  }
  const room = card.group === 'tower' ? freeTowerSlot(game, side) >= 0 : list.includes(null);
  if (!room) return toast(list.includes(null) ? 'The empty tower plots are still in ruins' : 'No free plot of that kind');
  placing = placing?.id === id ? null : { group: card.group, id };
  selected = null;
  play('click');
}

function choosePower(id: string) {
  if (!running) return;
  const check = quote(data, game, 0, { type: 'power', power: id, x: 0, y: 0 });
  if (!check.ok) {
    toast(check.reason!);
    return play('deny');
  }
  placing = null;
  // Reinforcements arrive at the keep, so there is nothing to aim.
  if (faction.powers[id].squad) {
    issue({ type: 'power', power: id, x: 0, y: 0 });
    return;
  }
  aiming = aiming === id ? null : id;
  play('click');
}

// Alerts ---------------------------------------------------------------------

let warned = false;
let wasCut = false;
let wasFull = false;
let cutWarnedAt = -60;
/** When the meter was first full or mercenaries first affordable, and when that was last pointed out. */
let idleSince = Infinity;
let idleWarnedAt = -999;
const IDLE_AFTER = 45;
const IDLE_EVERY = 90;
let alertTimer = 0;
function alarm(title: string, text: string) {
  const box = $('alert');
  box.innerHTML = `<b>${title}</b><span>${text}</span>`;
  box.hidden = false;
  play('horn');
  window.clearTimeout(alertTimer);
  alertTimer = window.setTimeout(() => (box.hidden = true), 5000);
}

// Menus ----------------------------------------------------------------------

function screen(html: string) {
  $('overlay').innerHTML = `<div class="window">${html}</div>`;
  $('overlay').hidden = false;
}

/** A square portrait beside the menu: yours on the left, the opponent's on the right. */
function portrait(side: 0 | 1): string {
  const def = data.factions[side === 0 ? factionId : foeFactionId];
  const colors = side === 0 ? def.teamColors.left : def.teamColors.right;
  const picture = buildingSprite(def.keep.sprite, colors, side === 1).toDataURL();
  const who = side === 0 ? 'You' : 'Opponent';
  const more = factionIds.length > 1 ? 'Click to change.' : 'More factions are not available yet.';
  return `<div class="fighter"><h3>${who}</h3><button class="faction side${side}" data-faction="${side}" data-tip="${def.name}: ${def.text}\n${more}">
    <img src="${picture}" alt="" /><b>${def.name}</b></button></div>`;
}

function mainMenu() {
  running = false;
  $('alert').hidden = true;
  screen(`
    <h1>Shardmarch</h1>
    <p class="tagline">Raise your buildings, march your armies, break their keep.</p>
    <div class="stack">
      <button data-start="easy">Easy <small>a relaxed first battle</small></button>
      <button data-start="normal">Normal <small>a steady opponent</small></button>
      <button data-start="hard">Hard <small>counters your army, same rules and income as you</small></button>
    </div>
    <div class="row choice"><span>Invasion after</span>${INVASION_CHOICES.map(
      (n) => `<button data-invasion="${n}" class="${n === saved.invasionAfter ? 'active' : ''}">${n} min</button>`,
    ).join('')}</div>
    <div class="row">
      <button data-screen="help">How to play</button>
      <button data-screen="counters">What beats what</button>
      <button data-screen="achievements">Achievements</button>
      <button data-screen="records">Records</button>
    </div>
    <p class="version">${__BUILD__}</p>`);
  $('overlay').insertAdjacentHTML('afterbegin', portrait(0));
  $('overlay').insertAdjacentHTML('beforeend', portrait(1));
}

const back = `<button data-screen="menu">Back</button>`;

/** The counter guide, from the menu or during a match (which it pauses). */
function showGuide() {
  if (running) paused = true;
  screen(`${guide(data, faction)}${running ? '<button data-action="resume">Back to the battle</button>' : back}`);
  updateControls();
}

const SCREENS: Record<string, () => void> = {
  menu: mainMenu,
  counters: showGuide,
  help: () =>
    screen(`
      <h2>How to play</h2>
      <ul>
        <li>Buildings train units for free, forever. Units march and fight on their own.</li>
        <li><b>Gold</b> comes from your keep, Gold Mines and defeated enemies. <b>Crystals</b> come from Gatherer Lodges, which take up a building plot. The farther a crystal is from your keep, the more each load is worth.</li>
        <li>Hover a card to see what its unit beats. The <b>?</b> button shows every match-up.</li>
        <li>Buildings earn EXP from their own units and offer perks when they level up.</li>
        <li>Losing units and buildings fills the commander meter: Frost Nova, Healing Rain, Meteor and Reinforcements.</li>
        <li>The <b>Shard Colossus</b>, bought at the keep, wakes when your base is broken into and marches out past the rift.</li>
        <li>Switch your army between Advance, Defend (fall back to your towers) and Charge.</li>
        <li>After ${data.invasion.start / 60} minutes a shard rift opens in the middle and shuts the far crystals. Have army at the rift or beyond it while the enemy has none to charge its meter (one enemy unit there stops it): a full meter summons a surge of monsters that fight for you (the meter then waits until they are dead), and only the side of the latest surge may work the far crystals. After ${data.invasion.eruptAfter}s without monsters, wild ones erupt and march on both keeps. Surges make the monsters stronger and every wave is larger. ${data.invasion.overrunAfter / 60} minutes after the rift opens, <b>Overrun</b> begins: every eruption is stronger than the last, until a keep falls.</li>
      </ul>
      <p><b>Keys:</b> 1-8 buildings · G lodge · M mine · T/Y towers · Z/X/C stance · Q/W/E/R powers · B damage report · A/D or arrows scroll · H home · Space pause · F speed · V match-ups · Esc cancel</p>
      ${back}`),
  achievements: () =>
    screen(`<h2>Achievements</h2><ul class="list">${ACHIEVEMENTS.map(
      (a) => `<li class="${saved.unlocked.includes(a.id) ? 'done' : ''}"><b>${saved.unlocked.includes(a.id) ? '★' : '☆'} ${a.name}</b> ${a.text}</li>`,
    ).join('')}</ul>${back}`),
  records: () =>
    screen(`<h2>Records</h2>
      <p>Fastest wins: ${(['easy', 'normal', 'hard'] as const).map((d) => `${d} ${saved.fastest[d] ? clock(saved.fastest[d]!) : '—'}`).join(' · ')}</p>
      <ul class="list">${
        saved.history.map((r) => `<li>${r.date} · ${r.difficulty} · <b>${r.result}</b> in ${clock(r.seconds)} · ${r.kills} kills</li>`).join('') ||
        '<li>No matches yet.</li>'
      }</ul><div class="row"><button data-action="log">Download last match log</button></div>${back}`),
};

const LOG_KEY = 'shardmarch.lastMatch';

/** Keeps the match so that it can still be downloaded after leaving it. */
function keepLog() {
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(log));
  } catch {
    // Without storage the log can only be downloaded from the match itself.
  }
}

function downloadLog() {
  if (running) keepLog();
  const text = log ? JSON.stringify(log) : localStorage.getItem(LOG_KEY);
  if (!text) return toast('No match to download yet');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = `shardmarch-match-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}

function pauseMenu() {
  keepLog();
  paused = true;
  screen(`<h2>Paused</h2><div class="stack">
    <button data-action="resume">Resume</button>
    <button data-action="music">Music: ${audioSettings.music ? 'on' : 'off'}</button>
    <button data-action="sound">Sound effects: ${audioSettings.sound ? 'on' : 'off'}</button>
    <button data-action="log">Download match log</button>
    <button data-screen="menu">Give up and return to menu</button></div>`);
}

function resume() {
  paused = false;
  $('overlay').hidden = true;
  updateControls();
}

function endScreen(fresh: string[]) {
  keepLog();
  const [me, foe] = game.sides;
  const title = game.winner === 0 ? 'Victory!' : game.winner === 1 ? 'Defeat' : 'Draw';
  const row = (name: string, a: number, b: number) => `<tr><td>${name}</td><td>${Math.round(a)}</td><td>${Math.round(b)}</td></tr>`;
  screen(`<h1>${title}</h1><p>${difficulty} · ${clock(game.time)}</p>
    <table><tr><th></th><th>You</th><th>Enemy</th></tr>
      ${row('Enemies defeated', me.stats.kills, foe.stats.kills)}
      ${row('Units trained', me.stats.spawned, foe.stats.spawned)}
      ${row('Gold earned', me.stats.goldEarned, foe.stats.goldEarned)}
      ${row('Crystals gathered', me.stats.crystalsEarned, foe.stats.crystalsEarned)}
      ${row('Highest building level', me.stats.maxLevel, foe.stats.maxLevel)}
    </table>
    ${fresh.length ? `<p class="unlocked">Unlocked: ${fresh.map((id) => ACHIEVEMENTS.find((a) => a.id === id)!.name).join(', ')}</p>` : ''}
    <div class="row"><button data-start="${difficulty}">Play again</button><button data-screen="menu">Main menu</button></div>
    <div class="row"><button data-action="log">Download match log</button></div>`);
}

function updateControls() {
  $('pause').textContent = paused ? '▶' : '❚❚';
  $('speed').textContent = `${speed}×`;
  $('mute').innerHTML = audioSettings.sound || audioSettings.music ? icon('sound', 'Sound on') : icon('muted', 'Sound off');
}

function setAudio(sound: boolean, music: boolean) {
  audioSettings.sound = saved.sound = sound;
  audioSettings.music = saved.music = music;
  save(saved);
  updateControls();
}

const toggleReport = () => ($('report').hidden = !$('report').hidden);

/** Destructive buttons act on the second click. A quick double-click does not count. */
function confirmed(button: HTMLElement): boolean {
  if (button.dataset.armed) return performance.now() - Number(button.dataset.armed) > 400;
  const before = button.innerHTML;
  button.dataset.armed = String(performance.now());
  button.innerHTML = '<span>Sure?</span>';
  window.setTimeout(() => {
    delete button.dataset.armed;
    button.innerHTML = before;
  }, 3000);
  play('click');
  return false;
}

// Input ----------------------------------------------------------------------

document.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement).closest<HTMLElement>('button');
  if (!target) return;
  const { start: level, screen: page, action, card, cmd, power, invasion, faction: picked } = target.dataset;
  if (picked !== undefined) {
    const next = (id: string) => factionIds[(factionIds.indexOf(id) + 1) % factionIds.length];
    if (picked === '0') factionId = next(factionId);
    else foeFactionId = next(foeFactionId);
    return mainMenu();
  }
  if (invasion) (setInvasion(Number(invasion)), save(saved), mainMenu());
  else if (level) start(level as Difficulty);
  else if (page) SCREENS[page]();
  else if (action === 'resume') resume();
  else if (action === 'log') downloadLog();
  else if (action === 'music') (setAudio(audioSettings.sound, !audioSettings.music), pauseMenu());
  else if (action === 'sound') (setAudio(!audioSettings.sound, audioSettings.music), pauseMenu());
  else if (card) chooseCard(card);
  else if (cmd) {
    const command: Command = JSON.parse(cmd);
    if (command.type !== 'demolish' || confirmed(target)) {
      // Shift buys every further level that can be paid for.
      const all = event.shiftKey && (command.type === 'upgrade' || command.type === 'research');
      if (issue(command) && all) while (quote(data, game, 0, command).ok) issue(command);
    }
  }
  else if (power) choosePower(power);
  else if (target.id === 'guide') showGuide();
  else if (target.id === 'stats') toggleReport();
  else if (target.id === 'pause' && running) (paused ? resume() : pauseMenu(), updateControls());
  else if (target.id === 'speed') ((speed = speed === 1 ? 2 : speed === 2 ? 3 : 1), updateControls());
  else if (target.id === 'mute') {
    const on = !(audioSettings.sound || audioSettings.music);
    setAudio(on, on);
  }
  target.blur();
});

document.addEventListener('pointermove', (event) => {
  const tip = (event.target as HTMLElement).closest?.<HTMLElement>('[data-tip]');
  const box = $('tooltip');
  box.hidden = !tip;
  if (!tip) return;
  const unit = tip.dataset.unit;
  box.classList.toggle('rich', !!unit);
  if (!unit) box.textContent = tip.dataset.tip!;
  else if (box.dataset.shown !== unit + tip.dataset.tip) box.innerHTML = unitCard(data, faction, unit, tip.dataset.tip!);
  box.dataset.shown = unit ? unit + tip.dataset.tip : '';
  const x = Math.min(window.innerWidth - box.offsetWidth - 8, event.clientX + 14);
  const above = event.clientY - box.offsetHeight - 14;
  box.style.left = `${Math.max(8, x)}px`;
  box.style.top = `${above > 8 ? above : event.clientY + 18}px`;
});

const canvasPoint = (event: PointerEvent) => {
  const box = canvas.getBoundingClientRect();
  return { x: (event.clientX - box.left) / renderer.scale, y: (event.clientY - box.top) / renderer.scale };
};

canvas.addEventListener('pointerdown', (event) => {
  if (!running) return;
  if (event.button === 2) {
    placing = aiming = selected = null;
    return;
  }
  canvas.setPointerCapture(event.pointerId);
  drag = { x: event.clientX, camera: renderer.camera, moved: false };
});

canvas.addEventListener('pointermove', (event) => {
  mouse = { ...canvasPoint(event), inside: true };
  if (drag) {
    const dx = (event.clientX - drag.x) / renderer.scale;
    if (Math.abs(dx) > 4) drag.moved = true;
    if (drag.moved) renderer.camera = drag.camera - dx;
  }
});

canvas.addEventListener('pointerup', (event) => {
  const clicked = drag && !drag.moved;
  drag = null;
  if (!clicked || !running) return;
  const point = canvasPoint(event);
  if (aiming) {
    const world = renderer.toWorld(point.x, point.y);
    if (issue({ type: 'power', power: aiming, ...world })) aiming = null;
    return;
  }
  const slot = renderer.slotAt(point.x, point.y, 0, game);
  const free = slot !== null && slot.group === placing?.group && quoteSlotFree(slot);
  if (placing && slot && free) {
    if (placeAt(slot, placing) && !event.shiftKey) {
      placing = null;
      selected = slot;
    }
    return;
  }
  placing = null;
  selected = slot;
});

canvas.addEventListener('pointerleave', () => (mouse.inside = false));
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  renderer.camera += (event.deltaX || event.deltaY) / renderer.scale;
}, { passive: false });

const jumpTo = (event: PointerEvent) => {
  const box = minimap.getBoundingClientRect();
  renderer.camera = ((event.clientX - box.left) / box.width) * data.rules.field.width - renderer.width / 2;
};
minimap.addEventListener('pointerdown', (event) => {
  minimapDrag = true;
  minimap.setPointerCapture(event.pointerId);
  jumpTo(event);
});
minimap.addEventListener('pointermove', (event) => minimapDrag && jumpTo(event));
minimap.addEventListener('pointerup', () => (minimapDrag = false));

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (!running || event.ctrlKey || event.metaKey || event.altKey) return;
  if (key === 'escape') {
    if (placing || aiming || selected) placing = aiming = selected = null;
    else if (paused) resume();
    else pauseMenu();
    return updateControls();
  }
  if (key === ' ') {
    event.preventDefault();
    if (paused) resume();
    else pauseMenu();
    return updateControls();
  }
  if (paused) return;
  keys.add(key);
  if (event.repeat) return;
  const stances = { z: 'hold', x: 'advance', c: 'charge' } as const;
  const powers = powerOrder(data, factionId).map(([id]) => id);
  const card = buildCards(data, factionId).find((c) => c.key.toLowerCase() === key);
  if (card) chooseCard(card.id, event.shiftKey);
  else if (key in stances) issue({ type: 'stance', stance: stances[key as keyof typeof stances] });
  else if (key === 'n') issue({ type: 'mercenaries' });
  else if ('qwer'.includes(key) && powers['qwer'.indexOf(key)]) choosePower(powers['qwer'.indexOf(key)]);
  else if (key === 'f') ((speed = speed === 1 ? 2 : speed === 2 ? 3 : 1), updateControls());
  else if (key === 'h') renderer.camera = 0;
  else if (key === 'v') showGuide();
  else if (key === 'b') toggleReport();
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
window.addEventListener('resize', () => renderer.resize());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && running && !paused) {
    pauseMenu();
    updateControls();
  }
});

// Loop -----------------------------------------------------------------------

function finish() {
  running = false;
  $('alert').hidden = true;
  recordMatch(saved, game, difficulty);
  const fresh = unlock(saved, earned(game, difficulty));
  play(game.winner === 0 ? 'win' : 'lose');
  window.setTimeout(() => endScreen(fresh), 1500);
}

/** Says when something needs doing: gatherers cut off, or a commander meter with nowhere to fill. */
function warn() {
  const s = game.sides[0];
  const cut = s.plots.some((b) => b?.kind === 'lodge') && crystalUnsafe(data, game, 0, 'home');
  if (cut && !wasCut && game.time - cutWarnedAt >= 60) {
    cutWarnedAt = game.time;
    toast(s.keep.upgrades.crystal ? 'Your gatherers are cut off: they fall back to the Keep Crystal' : 'Your gatherers are cut off: they wait at the lodge');
    play('deny');
  }
  wasCut = cut;
  const full = s.meter >= data.rules.meter.max;
  if (full && !wasFull) {
    toast('Commander meter full: use a power (Q W E R)');
    play('levelup');
  }
  wasFull = full;
  // Unused strength that sits there: nag now and then, so that a full meter or a pile of gold is not forgotten.
  const hire = quote(data, game, 0, { type: 'mercenaries' }).ok;
  if (!full && !hire) idleSince = Infinity;
  else if (idleSince === Infinity) idleSince = game.time;
  if (game.time - idleSince >= IDLE_AFTER && game.time - idleWarnedAt >= IDLE_EVERY) {
    idleWarnedAt = game.time;
    const todo = [full && 'the commander meter is full (Q W E R)', hire && `you can afford mercenaries: ${mercenaryPrice(data, s)} gold (N)`].filter(Boolean);
    toast(`Unused for a while: ${todo.join(' and ')}`);
    play('levelup');
  }
}

/** Runs the simulation and the computer opponent for the elapsed time. */
function advance(dt: number) {
  const tick = 1 / data.rules.tickRate;
  pending += dt * speed;
  while (pending >= tick && game.winner === null) {
    pending -= tick;
    if (game.time >= nextThink) {
      nextThink = game.time + brain.interval;
      const before = game.events.length;
      brain.think(data, game, 1, (c) => record(log!, data, game, 1, c));
      showPower(before);
    }
    step(data, game);
    if (log) log.ticks = game.tick;
    renderer.addEvents(game.events);
    if (!warned && game.time >= data.invasion.start - data.invasion.warning) {
      warned = true;
      alarm('Something stirs...', `A shard rift opens in the middle in ${data.invasion.warning} seconds`);
    }
    for (const e of game.events) {
      if (e.type === 'rift') alarm('THE SHARD RIFT OPENS!', 'Hold the middle with more army than the enemy to summon monsters.');
      if (e.type === 'surge') {
        alarm(e.side === 0 ? 'YOUR SHARD SURGE!' : 'THE ENEMY SHARD SURGE!', `Level ${e.level} monsters march ${e.side === 0 ? 'with you' : 'on you'}.`);
      }
      if (e.type === 'eruption') toast(`The rift erupts: level ${e.level} monsters march on both keeps!`);
      if (e.type === 'overrun') alarm('OVERRUN!', 'Every eruption is now stronger than the last. Finish it.');
      if (e.type === 'colossus') alarm(e.side === 0 ? 'YOUR COLOSSUS WAKES!' : 'THE ENEMY COLOSSUS WAKES!', e.side === 0 ? 'It marches out past the rift.' : 'Fall back and let it crumble.');
      // The Colossus is heard wherever it rises.
      if (e.type === 'colossus') play('colossus');
      // Only what is on screen can be heard.
      if (e.x < renderer.camera - 40 || e.x > renderer.camera + renderer.width + 40) continue;
      if (e.type === 'melee' || e.type === 'shot' || e.type === 'death' || e.type === 'heal' || e.type === 'destroyed' || e.type === 'levelup' || e.type === 'slam') play(e.type);
      else if (e.type === 'impact' && e.kind === 'meteor') play('destroyed');
    }
    warn();
  }
}

function scroll(dt: number) {
  let direction = 0;
  if (keys.has('a') || keys.has('arrowleft')) direction -= 1;
  if (keys.has('d') || keys.has('arrowright')) direction += 1;
  if (mouse.inside && !drag) {
    if (mouse.x < 14) direction -= 1;
    else if (mouse.x > renderer.width - 14) direction += 1;
  }
  renderer.camera += direction * 420 * dt;
}

let achievementCheck = 0;

function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (!game) return;
  if (running && !paused) {
    advance(dt);
    scroll(dt);
    achievementCheck += dt;
    if (achievementCheck > 2) {
      achievementCheck = 0;
      for (const id of unlock(saved, earned(game, difficulty))) toast(`Achievement: ${ACHIEVEMENTS.find((a) => a.id === id)!.name}`);
    }
    if (game.winner !== null) finish();
  }
  hover = mouse.inside && !drag?.moved ? renderer.slotAt(mouse.x, mouse.y, 0, game) : null;
  canvas.style.cursor = aiming ? 'crosshair' : drag?.moved ? 'grabbing' : hover ? 'pointer' : 'grab';
  const view: View = {
    selected,
    hover,
    placing: placing?.group ?? null,
    aim: aiming && mouse.inside ? { ...renderer.toWorld(mouse.x, mouse.y), radius: faction.powers[aiming].radius } : null,
  };
  renderer.draw(game, view, paused ? 0 : dt);
  minimap.width = minimap.clientWidth;
  renderer.drawMinimap(minimap, game);
  hud.update(game, selected, placing);
  $('hint').textContent = running && !paused ? (aiming ? `Click the battlefield to cast ${faction.powers[aiming].name} (right-click cancels)` : hud.tip(game)) : '';
}

// Development-only helper for testing late-game situations quickly.
if (import.meta.env.DEV) {
  Object.assign(window, {
    shardmarch: {
      game: () => game,
      select: (slot: Slot) => (selected = slot),
      /** Lets a computer player take over the left side and skips ahead. */
      forward(seconds: number, kind: Difficulty = 'hard') {
        const me = createBrain(data, kind, 5);
        const end = game.time + seconds;
        let mine = 0;
        while (game.time < end && game.winner === null) {
          if (game.time >= mine) {
            mine = game.time + me.interval;
            me.think(data, game, 0, (c) => record(log!, data, game, 0, c));
          }
          advance(1 / data.rules.tickRate / speed);
        }
      },
    },
  });
}

// An empty battlefield behind the menu.
game = createGame(data, { seed: 1 });
fillBuildBar(data, factionId, faction.teamColors.left);
fillActions(data, factionId);
renderer.resize();
mainMenu();
requestAnimationFrame(frame);
