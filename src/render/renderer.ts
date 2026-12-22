import { depositRoom, towerWait } from '../sim/commands';
import type { GameData } from '../data/types';
import type { DepositId } from '../data/types';
import { crystalUnsafe } from '../sim/danger';
import { farCrystalsLocked } from '../sim/invasion';
import { depositPosition, slotPosition } from '../sim/layout';
import { statsOfUnit } from '../sim/stats';
import { type Game, type GameEvent, HORDE, type Owner, type Structure, type StructureKind, type Unit, isCivilian, type Side, type Projectile } from '../sim/types';
import { buildingSprite } from './buildings';
import { drawBehindUnit, drawStar, drawStructureUpgrades, drawUnitDecor, type Look, unitLook } from './looks';
import { launchHeight, PALETTE as P, unitSprite } from './sprites';

export type SlotGroup = 'plot' | 'mine' | 'tower' | 'keep';
export interface Slot {
  group: SlotGroup;
  index: number;
}

export interface View {
  selected: Slot | null;
  hover: Slot | null;
  /** Slot groups to highlight because something is waiting to be placed. */
  placing: 'plot' | 'mine' | 'tower' | null;
  aim: { x: number; y: number; radius: number } | null;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  life: number;
  max: number;
  color: string;
  size: number;
}

interface Ring {
  x: number;
  y: number;
  radius: number;
  life: number;
  max: number;
  color: string;
}

export const SLOT_KIND: Record<SlotGroup, StructureKind> = { plot: 'spawner', mine: 'mine', tower: 'tower', keep: 'keep' };
const SLOT_SIZE: Record<SlotGroup, [number, number]> = { plot: [38, 34], mine: [36, 30], tower: [22, 44], keep: [62, 76] };

/** Height above the ground at which towers and keeps shoot. */
const SHOT_HEIGHT = 10;
/** How high flyers are drawn above their shadow. */
const FLIGHT = 18;

/** Where a shot was first seen, and its height there and at the end. */
interface ShotPath {
  x: number;
  y: number;
  from: number;
  to: number;
}

/** A repeatable pseudo-random number, for scenery that must not flicker. */
const noise = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

export class Renderer {
  camera = 0;
  width = 640;
  height = 300;
  scale = 3;
  private ctx: CanvasRenderingContext2D;
  private particles: Particle[] = [];
  private rings: Ring[] = [];
  private shots = new Map<number, ShotPath>();
  private shake = 0;
  private clock = 0;
  private labels?: HTMLElement;

  constructor(
    private canvas: HTMLCanvasElement,
    private data: GameData,
  ) {
    this.ctx = canvas.getContext('2d')!;
  }

  reset() {
    this.particles = [];
    this.rings = [];
    this.shots.clear();
    this.camera = 0;
  }

  resize() {
    const box = this.canvas.parentElement!.getBoundingClientRect();
    this.scale = Math.max(2, Math.round(box.height / 215));
    this.width = Math.ceil(box.width / this.scale);
    this.height = Math.ceil(box.height / this.scale);
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.canvas.style.width = `${this.width * this.scale}px`;
    this.canvas.style.height = `${this.height * this.scale}px`;
    this.ctx.imageSmoothingEnabled = false;
  }

  clampCamera() {
    const max = Math.max(0, this.data.rules.field.width - this.width);
    this.camera = Math.max(0, Math.min(max, this.camera));
  }

  private get groundTop() {
    return Math.round(this.height * 0.26);
  }

  /** Screen y for a depth position on the battlefield. */
  private depthY(y: number) {
    const top = this.groundTop + 30;
    const bottom = this.height - 14;
    return top + (y / this.data.rules.field.depth) * (bottom - top);
  }

  toWorld(screenX: number, screenY: number) {
    const top = this.groundTop + 30;
    const bottom = this.height - 14;
    return { x: screenX + this.camera, y: ((screenY - top) / (bottom - top)) * this.data.rules.field.depth };
  }

  private slotRect(side: Side, group: SlotGroup, index: number) {
    const pos = slotPosition(this.data, side, SLOT_KIND[group], index);
    const [w, h] = SLOT_SIZE[group];
    return { x: pos.x - w / 2, y: this.depthY(pos.y) - h + 6, w, h, pos };
  }

  /** The player's slot under a canvas position, front-most first. */
  slotAt(screenX: number, screenY: number, side: Side, game: Game): Slot | null {
    const s = game.sides[side];
    const slots: Slot[] = [
      { group: 'keep', index: 0 },
      ...s.plots.map((_, index): Slot => ({ group: 'plot', index })),
      ...s.mines.map((_, index): Slot => ({ group: 'mine', index })),
      ...s.towers.map((_, index): Slot => ({ group: 'tower', index })),
    ];
    let best: Slot | null = null;
    let bestY = -Infinity;
    for (const slot of slots) {
      const r = this.slotRect(side, slot.group, slot.index);
      const wx = screenX + this.camera;
      if (wx >= r.x && wx <= r.x + r.w && screenY >= r.y && screenY <= r.y + r.h && r.pos.y > bestY) {
        best = slot;
        bestY = r.pos.y;
      }
    }
    return best;
  }

  /** Turns simulation events into particles. */
  addEvents(events: GameEvent[]) {
    for (const e of events) {
      const y = this.depthY(e.y);
      if (e.type === 'death') this.burst(e.x, y - 6, [P.R, P.m, P.K], 7, 40);
      else if (e.type === 'destroyed') {
        this.burst(e.x, y - 14, [P.N, P.W, P.O, P.D], 40, 80);
        this.shake = 0.3;
      } else if (e.type === 'melee') this.burst(e.x, y - 7, [P.H, P.Y], 2, 30);
      else if (e.type === 'heal') this.particles.push({ x: e.x, y: y - 14, vx: 0, vy: -14, gravity: 0, life: 0.7, max: 0.7, color: '#7dff8a', size: 0 });
      else if (e.type === 'spawn') this.burst(e.x, y - 4, e.promoted ? [P.G, P.Y] : [P.E], e.promoted ? 8 : 3, 20);
      else if (e.type === 'levelup') this.burst(e.x, y - 24, [P.G, P.Y, P.H], 24, 55);
      else if (e.type === 'leap') this.burst(e.x, y - 4, [P.E, P.n], 6, 30);
      else if (e.type === 'colossus') {
        // The ground breaks open and rings roll out from it.
        this.burst(e.x, y, [P.D, P.N, P.C, P.W], 120, 140);
        for (const [radius, life] of [[60, 0.6], [220, 1], [520, 1.4]]) this.rings.push({ x: e.x, y, radius, life, max: life, color: '#c9a6ff' });
        this.shake = 1.1;
      } else if (e.type === 'slam') {
        this.burst(e.x, y, [P.D, P.N, P.C, P.W], 26, 90);
        this.rings.push({ x: e.x, y, radius: e.radius, life: 0.45, max: 0.45, color: '#e6d5ff' });
        this.shake = Math.max(this.shake, 0.25);
      }
      else if (e.type === 'power') {
        const color = e.kind === 'meteor' ? '#ff8a3a' : e.kind === 'healRain' ? '#7dff8a' : e.kind === 'reinforce' ? '#ffe27a' : '#9fe8ff';
        this.rings.push({ x: e.x, y, radius: e.radius, life: 1, max: 1, color });
      } else if (e.type === 'impact') {
        if (e.kind === 'meteor') {
          this.burst(e.x, y, [P.O, P.Y, P.R, P.D], 70, 120);
          this.rings.push({ x: e.x, y, radius: e.radius, life: 0.5, max: 0.5, color: '#ffd27a' });
          this.shake = 0.45;
        } else {
          this.burst(e.x, y - 5, e.kind === 'fireball' ? [P.O, P.Y] : [P.P, P.C], 12, 50);
        }
      }
    }
  }

  private burst(x: number, y: number, colors: string[], count: number, speed: number) {
    if (this.particles.length > 700) return;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({
        x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - speed * 0.5, gravity: 120,
        life: 0.3 + Math.random() * 0.4, max: 0.7, color: colors[i % colors.length], size: 1 + (i % 3 === 0 ? 1 : 0),
      });
    }
  }

  draw(game: Game, view: View, dt: number) {
    const c = this.ctx;
    this.clock += dt;
    this.clampCamera();
    this.shake = Math.max(0, this.shake - dt);
    const jitter = this.shake > 0 ? Math.round((Math.random() - 0.5) * 8 * this.shake) : 0;
    const cam = Math.round(this.camera) + jitter;

    this.drawBackdrop(cam);
    c.save();
    c.translate(-cam, 0);
    this.drawGround(cam);
    this.drawSlots(game, view);
    if (game.rift) this.drawRift(game);

    // Everything standing on the ground is painted back to front.
    const scene: { y: number; draw: () => void }[] = [];
    const visible = (x: number) => x > cam - 50 && x < cam + this.width + 50;
    for (const side of game.sides) {
      for (const s of [side.keep, ...side.plots, ...side.mines, ...side.towers]) {
        if (s && visible(s.x)) scene.push({ y: s.y, draw: () => this.drawStructure(game, s) });
      }
    }
    for (const ruin of this.ruins(game)) {
      if (visible(ruin.x)) scene.push({ y: ruin.y, draw: () => this.drawRubble(ruin.x, ruin.y) });
    }
    for (const deposit of this.deposits(game)) {
      scene.push({ y: deposit.y - 8, draw: () => this.drawCrystals(deposit.x, deposit.y, deposit.rich) });
    }
    for (const u of game.units) if (visible(u.x)) scene.push({ y: u.y, draw: () => this.drawUnit(game, u) });
    scene.sort((a, b) => a.y - b.y);
    for (const item of scene) item.draw();
    // Drawn after everything on the ground, so no building hides them.
    this.drawTraining(game, visible);
    this.placeLabels(game, cam);

    this.drawZones(game);
    this.drawProjectiles(game);
    this.drawParticles(dt);
    if (view.aim) this.ellipse(view.aim.x, this.depthY(view.aim.y), view.aim.radius, '#fff');
    c.restore();
  }

  private drawBackdrop(cam: number) {
    const c = this.ctx;
    const horizon = this.groundTop;
    const sky = ['#2c2a5a', '#3d3d78', '#55589a', '#7b7fb8', '#b48fb0', '#e8a58c', '#f6c98f'];
    sky.forEach((color, i) => {
      c.fillStyle = color;
      c.fillRect(0, Math.floor((i * horizon) / sky.length), this.width, Math.ceil(horizon / sky.length) + 1);
    });
    c.fillStyle = '#ffe9b0';
    c.fillRect(Math.round(this.width * 0.72 - cam * 0.03), Math.round(horizon * 0.35), 16, 16);
    const hills = (speed: number, color: string, height: number, step: number, seed: number) => {
      c.fillStyle = color;
      const offset = cam * speed;
      for (let x = -step; x < this.width + step; x += 3) {
        const at = (x + offset) / step;
        const i = Math.floor(at);
        const t = at - i;
        const h = height * (0.35 + 0.65 * (noise(i + seed) * (1 - t) + noise(i + 1 + seed) * t));
        c.fillRect(x, horizon - Math.round(h), 3, Math.round(h) + 1);
      }
    };
    hills(0.15, '#5a4f7d', horizon * 0.62, 90, 3);
    hills(0.35, '#3f4a68', horizon * 0.36, 55, 41);
    hills(0.6, '#2f4a4f', horizon * 0.17, 14, 77);
  }

  private drawGround(cam: number) {
    const c = this.ctx;
    const top = this.groundTop;
    const width = this.data.rules.field.width;
    c.fillStyle = '#4c7a45';
    c.fillRect(cam - 8, top, this.width + 16, this.height - top);
    c.fillStyle = '#3f6a3c';
    c.fillRect(cam - 8, top, this.width + 16, 3);
    // Worn path down the middle.
    const mid = this.depthY(50);
    c.fillStyle = '#8a7650';
    c.fillRect(this.data.rules.field.keepX, mid - 7, width - 2 * this.data.rules.field.keepX, 14);
    for (let i = Math.floor(cam / 11) - 1; i * 11 < cam + this.width + 11; i++) {
      const x = i * 11 + noise(i) * 8;
      const y = top + 6 + noise(i + 500) * (this.height - top - 10);
      c.fillStyle = noise(i + 900) > 0.5 ? '#5d8f4f' : '#3f6a3c';
      c.fillRect(Math.round(x), Math.round(y), 2, 1);
      c.fillRect(Math.round(x) + 1, Math.round(y) - 1, 1, 1);
      if (noise(i + 1300) > 0.92) {
        c.fillStyle = noise(i + 7) > 0.5 ? '#e8dcc0' : '#d88ab0';
        c.fillRect(Math.round(x) + 4, Math.round(y) + 3, 2, 2);
      }
      c.fillStyle = '#a08c62';
      c.fillRect(Math.round(x), Math.round(mid - 5 + noise(i + 60) * 9), 2, 1);
    }
  }

  private drawSlots(game: Game, view: View) {
    const c = this.ctx;
    const s = game.sides[0];
    const groups = { plot: s.plots, mine: s.mines, tower: s.towers };
    for (const [group, list] of Object.entries(groups) as ['plot' | 'mine' | 'tower', (Structure | null)[]][]) {
      list.forEach((structure, index) => {
        const r = this.slotRect(0, group, index);
        const baseY = Math.round(this.depthY(r.pos.y));
        const hovered = view.hover?.group === group && view.hover.index === index;
        const selected = view.selected?.group === group && view.selected.index === index;
        if (!structure) {
          c.fillStyle = view.placing === group ? (hovered ? '#fff' : '#ffe27a') : hovered || selected ? '#fff' : '#2f5130';
          const w = group === 'tower' ? 16 : 30;
          const x = Math.round(r.pos.x - w / 2);
          for (let i = 0; i < w; i += 4) {
            c.fillRect(x + i, baseY - 6, 2, 1);
            c.fillRect(x + i, baseY + 4, 2, 1);
          }
          c.fillRect(x, baseY - 3, 1, 4);
          c.fillRect(x + w - 1, baseY - 3, 1, 4);
          if (view.placing === group || hovered) {
            c.fillRect(Math.round(r.pos.x) - 3, baseY - 1, 7, 1);
            c.fillRect(Math.round(r.pos.x), baseY - 4, 1, 7);
          }
        }
      });
    }
    const chosen = view.selected ?? view.hover;
    if (chosen) {
      const r = this.slotRect(0, chosen.group, chosen.index);
      c.strokeStyle = view.selected ? '#ffe27a' : '#ffffff';
      c.lineWidth = 1;
      c.strokeRect(Math.round(r.x) - 0.5, Math.round(r.y) - 0.5, r.w + 1, r.h + 1);
    }
    // Attack ranges of a selected tower or keep.
    if (view.selected?.group === 'tower' || view.selected?.group === 'keep') {
      const target = view.selected.group === 'keep' ? s.keep : s.towers[view.selected.index];
      if (target) {
        const faction = this.data.factions[s.faction];
        const def = target.kind === 'keep' ? faction.keep : faction.towers[target.type];
        const ups = target.kind === 'keep' ? faction.keep.upgrades : faction.towerUpgrades;
        this.ellipse(target.x, this.depthY(target.y), def.range + (target.upgrades.range ?? 0) * ups.range.value, '#ffe27a');
      }
    }
  }

  private ellipse(x: number, y: number, radius: number, color: string) {
    const c = this.ctx;
    const squash = (this.height - 14 - this.groundTop - 30) / this.data.rules.field.depth;
    c.fillStyle = color;
    const steps = Math.max(24, Math.round(radius / 2));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2 + this.clock * 0.5;
      c.fillRect(Math.round(x + Math.cos(a) * radius), Math.round(y + Math.sin(a) * radius * squash), 2, 1);
    }
  }

  /** The tear in the middle of the field that the monsters come from. */
  /** The rift and the ground around it, tinted by the side that is charging its surge. */
  private drawRift(game: Game) {
    const c = this.ctx;
    const x = this.data.rules.field.width / 2;
    const top = this.depthY(0) - 24;
    const bottom = this.depthY(this.data.rules.field.depth);
    const { radius, minHold } = this.data.invasion;
    const [a, b] = game.rift!.hold;
    // Purple while both are there, as nobody is charging.
    const holder = (a > 0 && b > 0) || a + b < minHold ? HORDE : a > b ? 0 : 1;
    const [tint] = this.team(game, holder);
    const ground = this.depthY(0);
    c.globalAlpha = 0.16;
    c.fillStyle = tint;
    c.fillRect(x - radius, ground, radius * 2, bottom - ground);
    c.globalAlpha = 0.7;
    for (let y = ground; y < bottom; y += 6) for (const edge of [x - radius, x + radius]) c.fillRect(edge, Math.round(y), 1, 3);
    c.globalAlpha = 1;
    for (let y = top; y < bottom; y += 2) {
      const bulge = Math.sin(((y - top) / (bottom - top)) * Math.PI);
      const w = Math.round(2 + bulge * (7 + Math.sin(this.clock * 6 + y * 0.3) * 3));
      c.fillStyle = 'rgba(155,79,216,0.55)';
      c.fillRect(Math.round(x - w), Math.round(y), w * 2, 2);
      c.fillStyle = '#e8c8ff';
      c.fillRect(Math.round(x + Math.sin(this.clock * 3 + y * 0.15) * 2), Math.round(y), 2, 2);
    }
  }

  private team(game: Game, owner: Owner): [string, string] {
    if (owner === HORDE) return this.data.invasion.color;
    const colors = this.data.factions[game.sides[owner].faction].teamColors;
    return owner === 0 ? colors.left : colors.right;
  }

  private drawStructure(game: Game, s: Structure) {
    const c = this.ctx;
    const faction = this.data.factions[game.sides[s.side].faction];
    const name =
      s.kind === 'keep' ? faction.keep.sprite
      : s.kind === 'mine' ? faction.goldMine.sprite
      : s.kind === 'lodge' ? faction.lodge.sprite
      : s.kind === 'tower' ? faction.towers[s.type].sprite
      : faction.spawners[s.type].sprite;
    const image = buildingSprite(name, this.team(game, s.side), s.side === 1);
    const x = Math.round(s.x - image.width / 2);
    const y = Math.round(this.depthY(s.y) - image.height + 6);
    c.fillStyle = 'rgba(20,20,30,0.3)';
    c.fillRect(x + 2, y + image.height - 3, image.width - 4, 4);
    // Buildings turn see-through while units walk behind them.
    const hiding = game.units.some((u) => {
      const feet = this.depthY(u.y);
      return u.y < s.y && Math.abs(u.x - s.x) < image.width / 2 + 2 && feet > y + 4;
    });
    c.globalAlpha = hiding ? 0.5 : 1;
    c.drawImage(image, x, y);
    const upgrades =
      s.kind === 'spawner' ? faction.spawnerUpgrades
      : s.kind === 'lodge' ? faction.lodge.upgrades
      : s.kind === 'mine' ? faction.goldMine.upgrades
      : s.kind === 'tower' ? faction.towerUpgrades
      : faction.keep.upgrades;
    drawStructureUpgrades(c, s, upgrades, { x, y, w: image.width, h: image.height }, this.team(game, s.side), this.clock);
    c.globalAlpha = 1;
    if (game.time - s.attackedAt < 0.08) {
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.fillRect(x + 4, y + image.height / 2, image.width - 8, image.height / 2 - 4);
    }
    for (let i = 1; i < s.level; i++) {
      c.fillStyle = P.K;
      c.fillRect(x + i * 6 - 5, y + image.height - 1, 5, 5);
      c.fillStyle = P.G;
      c.fillRect(x + i * 6 - 4, y + image.height, 3, 3);
    }
    // A bouncing marker asks the player to pick a veterancy perk.
    if (s.side === 0 && (s.kind === 'spawner' || s.kind === 'tower') && s.perks.length < s.level - 1) {
      const up = Math.round(Math.sin(this.clock * 6) * 2);
      c.fillStyle = P.K;
      c.fillRect(s.x - 4, y - 14 + up, 9, 11);
      c.fillStyle = P.Y;
      c.fillRect(s.x - 1, y - 12 + up, 3, 5);
      c.fillRect(s.x - 1, y - 6 + up, 3, 2);
    }
    if (s.kind !== 'mine' && s.hp < s.maxHp) this.bar(s.x, y - 3, s.kind === 'keep' ? 50 : 24, s.hp / s.maxHp, s.side);
  }

  private bar(x: number, y: number, width: number, fraction: number, side: Owner) {
    const c = this.ctx;
    const left = Math.round(x - width / 2);
    c.fillStyle = P.K;
    c.fillRect(left - 1, Math.round(y) - 1, width + 2, 4);
    c.fillStyle = side === 0 ? '#6fe06f' : side === 1 ? '#ff7a5c' : '#c77bff';
    c.fillRect(left, Math.round(y), Math.max(1, Math.round(width * fraction)), 2);
  }

  private drawUnit(game: Game, u: Unit) {
    const c = this.ctx;
    const def = statsOfUnit(this.data, game, u).def;
    const look: Look = u.side === HORDE ? { swap: {}, research: {} } : unitLook(this.data.factions[game.sides[u.side].faction], u);
    const sprite = unitSprite(def.sprite, this.team(game, u.side), u.facing === -1, look.swap);
    const step = u.moving || def.flying ? Math.floor((this.clock * (def.flying ? 5 : def.speed / 5) + u.id) % 2) : 0;
    const scale = def.scale ?? (u.promoted ? this.data.rules.promoted.scale : 1);
    const w = Math.round(sprite.width * scale);
    const h = Math.round(sprite.height * scale);
    // A short lunge shows the attack.
    const since = game.time - u.attackedAt;
    const lunge = since >= 0 && since < 0.18 ? u.facing * 2 : 0;
    const float = def.flying ? FLIGHT + Math.round(Math.sin(this.clock * 4 + u.id) * 2) : 0;
    // A pounce is shown as an arc from where it began to where it landed.
    const jump = u.leapt ? Math.min(1, (game.time - u.leapt.at) / 0.35) : 1;
    const atX = jump < 1 ? u.leapt!.x + (u.x - u.leapt!.x) * jump : u.x;
    const ground = this.depthY(jump < 1 ? u.leapt!.y + (u.y - u.leapt!.y) * jump : u.y);
    const lift = float + (jump < 1 ? Math.round(Math.sin(jump * Math.PI) * 24) : 0);
    const x = Math.round(atX - w / 2) + lunge;
    const y = Math.round(ground - h + 2 - lift);
    c.fillStyle = 'rgba(20,20,30,0.3)';
    c.fillRect(Math.round(atX - w / 3), Math.round(ground), Math.round((w * 2) / 3), 2);
    // Surge monsters stand on their side's colour.
    const commander = u.loyal;
    if (commander !== undefined) {
      c.fillStyle = this.team(game, commander)[0];
      c.fillRect(Math.round(atX - w / 2), Math.round(ground), w, 2);
    }
    const box = { x, y, w, h, ground: Math.round(ground), facing: u.facing, id: u.id, moving: u.moving, clock: this.clock };
    drawBehindUnit(c, look, box);
    if (u.type === 'colossus') {
      // It rises out of the ground, glows, and rears up before each blow lands.
      const risen = Math.min(1, (game.time - (u.bornAt ?? 0)) / 1.2);
      const rear = since >= 0 && since < 0.3 ? Math.round(Math.sin((since / 0.3) * Math.PI) * 10) : 0;
      c.fillStyle = `rgba(170,120,255,${0.18 + 0.12 * Math.sin(this.clock * 7)})`;
      c.fillRect(x - 6, Math.round(ground) - 4, w + 12, 8);
      const shown = Math.max(1, Math.round(sprite.frames[step].height * risen));
      c.drawImage(sprite.frames[step], 0, 0, sprite.frames[step].width, shown, x, y + Math.round(h * (1 - risen)) - rear, w, Math.round(h * risen));
    } else c.drawImage(sprite.frames[step], x, y, w, h);
    drawUnitDecor(c, look, box);
    if (u.mend) this.hammer(atX, ground, u);
    if ((u.frozenUntil ?? 0) > game.time) {
      c.fillStyle = 'rgba(170,230,255,0.6)';
      c.fillRect(x, y + 1, w, h - 1);
      c.fillStyle = '#e8fbff';
      for (const [dx, dy] of [[0, 1], [w - 1, 3], [1, h - 3], [w - 2, h - 2], [w >> 1, 0]]) c.fillRect(x + dx, y + dy, 2, 2);
    }
    if (u.slowUntil > game.time) {
      c.fillStyle = 'rgba(150,220,255,0.5)';
      c.fillRect(x + 1, y + h - 5, w - 2, 4);
    }
    if (u.burnUntil > game.time) {
      c.fillStyle = Math.floor(this.clock * 12) % 2 ? P.O : P.Y;
      c.fillRect(Math.round(atX) - 2 + (u.id % 4), y - 2, 2, 3);
    }
    if (game.time - u.struckAt < 0.08) {
      c.fillStyle = 'rgba(255,255,255,0.6)';
      c.fillRect(Math.round(atX) - 2, y + Math.round(h / 2) - 2, 4, 4);
    }
    if (u.hp < u.maxHp) this.bar(atX, y - 3, Math.max(8, w - 4), u.hp / u.maxHp, commander ?? u.side);
    if (u.promoted) drawStar(c, Math.round(atX), y - 8);
    if (u.gather?.carry) {
      c.fillStyle = P.C;
      c.fillRect(x + 2, y - 3, 4, 4);
    }
  }

  /** The repairman's hammer, which swings while he works. */
  private hammer(x: number, ground: number, u: Unit) {
    const c = this.ctx;
    const up = u.mend!.working && Math.floor(this.clock * 4) % 2 ? 4 : 0;
    const hx = Math.round(x + u.facing * 5);
    const hy = Math.round(ground - 8 - up);
    c.fillStyle = P.K;
    c.fillRect(hx - 3, hy - 3, 7, 5);
    c.fillRect(hx - 1, hy + 1, 3, 6);
    c.fillStyle = '#aab2c8';
    c.fillRect(hx - 2, hy - 2, 5, 3);
    c.fillStyle = '#b07a4a';
    c.fillRect(hx, hy + 1, 1, 5);
  }

  /** Every crystal on the field, labelled with the player's gatherers and the room there. */
  private deposits(game: Game) {
    const s = game.sides[0];
    const lodge = this.data.factions[s.faction].lodge;
    // The load shown includes the best sack upgrade among the player's lodges.
    const sacks = Math.max(0, ...s.plots.map((b) => (b?.kind === 'lodge' ? (b.upgrades.carry ?? 0) : 0)));
    const load = lodge.carry + sacks * lodge.upgrades.carry.value;
    const label = (id: DepositId) => {
      if ((id === 'rich' || id === 'enemy') && farCrystalsLocked(game, 0)) return ['locked', ''];
      // Explains why the gatherers are standing at their lodge.
      if (s.plots.some((b) => b?.kind === 'lodge') && crystalUnsafe(this.data, game, 0, id)) return ['unsafe', ''];
      const d = lodge.deposits.find((x) => x.id === id)!;
      const used = game.units.filter((u) => u.side === 0 && u.gather?.phase !== 'wait' && u.gather?.deposit === id).length;
      const room = depositRoom(s, d);
      return [`${used}/${room}`, `+${Math.round(load * d.carryMultiplier)}`];
    };
    const list = [
      { ...depositPosition(this.data, 0, 'home'), rich: false, label: label('home') },
      { ...depositPosition(this.data, 0, 'rich'), rich: true, label: label('rich') },
      { ...depositPosition(this.data, 0, 'enemy'), rich: false, label: label('enemy') },
    ];
    if (s.keep.upgrades.crystal) list.push({ ...depositPosition(this.data, 0, 'keep'), rich: false, label: label('keep') });
    if (game.sides[1].keep.upgrades.crystal) list.push({ ...depositPosition(this.data, 1, 'keep'), rich: false, label: [] });
    return list;
  }

  /** A thin line under each unit building: how far the next unit is along. */
  private drawTraining(game: Game, visible: (x: number) => boolean) {
    const c = this.ctx;
    for (const side of game.sides) {
      const faction = this.data.factions[side.faction];
      for (const s of side.plots) {
        if (!s || !visible(s.x)) continue;
        // A lodge only shows a bar while a lost gatherer is being replaced.
        if (s.kind === 'lodge' && s.timer <= 0) continue;
        const needed = s.kind === 'lodge' ? this.data.rules.gatherer.respawn : faction.spawners[s.type].spawnInterval;
        const x = Math.round(s.x) - 8;
        const y = Math.round(this.depthY(s.y)) + 7;
        c.fillStyle = 'rgba(26,20,35,0.55)';
        c.fillRect(x, y, 16, 1);
        c.fillStyle = '#e8d27a';
        c.fillRect(x, y, Math.round(16 * Math.min(1, s.timer / needed)), 1);
      }
    }
  }

  /** Crystal counts are page text, which can be much smaller than the game's pixels. */
  private placeLabels(game: Game, cam: number) {
    if (!this.labels) {
      this.labels = document.createElement('div');
      this.labels.id = 'labels';
      this.canvas.after(this.labels);
    }
    const list = [
      ...this.deposits(game).filter((d) => d.label.length),
      ...this.ruins(game),
    ];
    while (this.labels.children.length < list.length) this.labels.append(document.createElement('span'));
    [...this.labels.children].forEach((el, i) => {
      const span = el as HTMLElement;
      const d = list[i];
      span.hidden = !d;
      if (!d) return;
      const html = `${d.label[0]} <b>${d.label[1]}</b>`;
      if (span.innerHTML !== html) span.innerHTML = html;
      span.style.left = `${(d.x - cam) * this.scale}px`;
      span.style.top = `${(this.depthY(d.y) + 5) * this.scale}px`;
    });
  }

  /** Tower plots of either side that cannot be built on yet, with the seconds left. */
  private ruins(game: Game) {
    return ([0, 1] as Side[]).flatMap((side) => {
      const s = game.sides[side];
      return s.towers.flatMap((t, index) => {
        const wait = t ? 0 : Math.ceil(towerWait(game, s, index));
        return wait ? [{ ...slotPosition(this.data, side, 'tower', index), label: ['ruins', `${wait}s`] }] : [];
      });
    });
  }

  /** What is left of a destroyed tower: a stump of wall among fallen stones. */
  private drawRubble(x: number, y: number) {
    const c = this.ctx;
    const base = Math.round(this.depthY(y)) + 3;
    const stones = [[-10, 0, 6, 4], [-5, -3, 5, 7], [0, -1, 5, 5], [5, 0, 6, 3], [-2, 3, 4, 3], [9, 2, 3, 2], [-12, 3, 3, 2]];
    c.fillStyle = 'rgba(20,20,30,0.3)';
    c.fillRect(Math.round(x) - 11, base - 1, 23, 4);
    for (const [dx, dy, w, h] of stones) {
      const left = Math.round(x) + dx;
      const top = base + dy - h;
      c.fillStyle = P.K;
      c.fillRect(left - 1, top - 1, w + 2, h + 2);
      c.fillStyle = P.f;
      c.fillRect(left, top, w, h);
      c.fillStyle = P.F;
      c.fillRect(left, top, w - 1, 1);
    }
  }

  private drawCrystals(x: number, y: number, rich: boolean) {
    const c = this.ctx;
    const base = Math.round(this.depthY(y));
    const shards = rich ? [[-12, 14], [-5, 22], [3, 17], [10, 12], [-1, 9]] : [[-8, 9], [-2, 14], [5, 8]];
    shards.forEach(([dx, h], i) => {
      const left = Math.round(x + dx);
      c.fillStyle = P.K;
      c.fillRect(left - 1, base - h - 1, 7, h + 2);
      c.fillStyle = rich ? P.P : P.c;
      c.fillRect(left, base - h, 5, h);
      c.fillStyle = rich ? '#c9a0ff' : P.C;
      c.fillRect(left, base - h, 2, h - 1);
      if (Math.floor(this.clock * 2 + i) % 5 === 0) {
        c.fillStyle = P.H;
        c.fillRect(left + 1, base - h + 2, 1, 2);
      }
    });
  }

  private drawZones(game: Game) {
    const c = this.ctx;
    for (const z of game.zones) {
      const y = this.depthY(z.y);
      if (z.kind === 'meteor') {
        const left = Math.max(0, z.start - game.time) / 0.8;
        this.ellipse(z.x, y, z.radius, '#ff8a3a');
        const mx = z.x - left * 90;
        const my = y - left * 200;
        c.fillStyle = P.R;
        c.fillRect(mx - 7, my - 9, 10, 10);
        c.fillStyle = P.O;
        c.fillRect(mx - 4, my - 6, 10, 10);
        c.fillStyle = P.Y;
        c.fillRect(mx - 1, my - 3, 5, 5);
        continue;
      }
      const rain = z.kind === 'healRain';
      this.ellipse(z.x, y, z.radius, rain ? '#7dff8a' : '#9fe8ff');
      c.fillStyle = rain ? '#a8ffb0' : '#d8f6ff';
      for (let i = 0; i < 28; i++) {
        const phase = (this.clock * (rain ? 1.8 : 0.5) + noise(i)) % 1;
        const px = z.x + (noise(i + 40) - 0.5) * 2 * z.radius;
        c.fillRect(Math.round(px), Math.round(y - 40 + phase * 45 + (noise(i + 80) - 0.5) * 20), rain ? 1 : 2, rain ? 4 : 2);
      }
    }
  }

  private drawProjectiles(game: Game) {
    const c = this.ctx;
    const flying = new Set(game.projectiles.map((p) => p.id));
    for (const id of this.shots.keys()) if (!flying.has(id)) this.shots.delete(id);
    for (const p of game.projectiles) {
      let path = this.shots.get(p.id);
      if (!path) this.shots.set(p.id, (path = this.shotPath(game, p)));
      const done = Math.hypot(p.x - path.x, p.y - path.y);
      const share = done / (done + Math.hypot(p.tx - p.x, p.ty - p.y) || 1);
      const x = Math.round(p.x);
      const y = Math.round(this.depthY(p.y) - path.from - (path.to - path.from) * share);
      const dir = p.tx >= p.x ? 1 : -1;
      // Perks can tint a projectile and give it a trail.
      const tint = this.projectileTint(game, p.hit.attackerId);
      if (tint) {
        c.fillStyle = tint;
        for (let i = 1; i <= 3; i++) c.fillRect(x - dir * (3 + i * 3), y - 1 + ((i + Math.floor(this.clock * 20)) % 3), 4 - i, 2);
      }
      if (p.kind === 'arrow') {
        c.fillStyle = P.K;
        c.fillRect(x - 3, y, 7, 1);
        c.fillStyle = tint ?? P.E;
        c.fillRect(x + dir * 2, y - (tint ? 1 : 0), tint ? 3 : 1, tint ? 3 : 1);
      } else {
        const [outer, inner] = p.kind === 'fireball' ? [P.O, P.Y] : p.kind === 'arcane' ? [P.p, P.P] : [P.G, P.H];
        c.fillStyle = tint ?? outer;
        c.fillRect(x - 2, y - 2, 5, 5);
        c.fillRect(x - dir * 4, y - 1, 2, 3);
        c.fillStyle = inner;
        c.fillRect(x - 1, y - 1, 3, 3);
      }
    }
  }

  /** A unit's shot leaves from its weapon and ends at the target's middle. */
  private shotPath(game: Game, p: Projectile): ShotPath {
    const path = { x: p.x, y: p.y, from: SHOT_HEIGHT, to: SHOT_HEIGHT };
    const { attackerId, side, unitType, targetId } = p.hit;
    const def = side === HORDE ? this.data.invasion.units[unitType] : this.data.factions[game.sides[side].faction].units[unitType];
    // Towers and keeps are not units.
    if (!def) return path;
    const size = (u: Unit | undefined, scale?: number) => scale ?? (u?.promoted ? this.data.rules.promoted.scale : 1);
    const shooter = game.units.find((u) => u.id === attackerId);
    path.from = launchHeight(def.sprite) * size(shooter, def.scale) + (def.flying ? FLIGHT : 0);
    const target = game.units.find((u) => u.id === targetId);
    if (target) {
      const aimed = statsOfUnit(this.data, game, target).def;
      const height = unitSprite(aimed.sprite, this.team(game, target.side), false).height;
      path.to = (height * size(target, aimed.scale)) / 2 + (aimed.flying ? FLIGHT : 0);
    }
    return path;
  }

  private projectileTint(game: Game, attackerId: number): string | undefined {
    const u = game.units.find((o) => o.id === attackerId) ?? game.sides.flatMap((s) => s.towers).find((t) => t?.id === attackerId);
    if (!u || u.side === HORDE) return undefined;
    const { perks } = this.data.factions[game.sides[u.side].faction];
    return u.perks.map((id) => perks[id].look?.projectile).find(Boolean);
  }

  private drawParticles(dt: number) {
    const c = this.ctx;
    this.particles = this.particles.filter((p) => (p.life -= dt) > 0);
    for (const p of this.particles) {
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      c.fillStyle = p.color;
      if (p.size) c.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      else {
        // A small plus sign for healing.
        c.fillRect(Math.round(p.x) - 2, Math.round(p.y), 5, 1);
        c.fillRect(Math.round(p.x), Math.round(p.y) - 2, 1, 5);
      }
    }
    this.rings = this.rings.filter((r) => (r.life -= dt) > 0);
    for (const r of this.rings) this.ellipse(r.x, r.y, r.radius * (1.2 - (r.life / r.max) * 0.4), r.color);
  }

  /** The strip that shows the whole battlefield. */
  drawMinimap(canvas: HTMLCanvasElement, game: Game) {
    const c = canvas.getContext('2d')!;
    const field = this.data.rules.field;
    const w = canvas.width;
    const h = canvas.height;
    const mx = (x: number) => Math.round((x / field.width) * w);
    const my = (y: number) => Math.round((y / field.depth) * (h - 6)) + 2;
    c.fillStyle = '#2c4a30';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#6b5c40';
    c.fillRect(mx(field.keepX), h / 2 - 2, mx(field.width - 2 * field.keepX), 4);
    for (const x of [depositPosition(this.data, 0, 'home').x, depositPosition(this.data, 1, 'home').x, field.richCrystalX]) {
      c.fillStyle = P.C;
      c.fillRect(mx(x) - 2, h / 2 - 3, 4, 6);
    }
    for (const side of [0, 1] as Side[]) {
      const [color] = this.team(game, side);
      const s = game.sides[side];
      for (const b of [s.keep, ...s.plots, ...s.mines, ...s.towers]) {
        if (!b) continue;
        const size = b.kind === 'keep' ? 10 : 5;
        const alarm = game.time - b.attackedAt < 1.5 && Math.floor(this.clock * 6) % 2;
        c.fillStyle = alarm ? '#fff' : color;
        c.fillRect(mx(b.x) - size / 2, my(b.y) - size / 2, size, size);
      }
      c.fillStyle = color;
      for (const u of game.units) if (u.side === side) c.fillRect(mx(u.x) - 1, my(u.y), isCivilian(u) ? 1 : 2, 2);
    }
    for (const u of game.units) {
      if (u.side !== HORDE) continue;
      c.fillStyle = u.loyal === undefined ? '#c77bff' : this.team(game, u.loyal)[0];
      c.fillRect(mx(u.x) - 1, my(u.y), 2, 2);
    }
    c.strokeStyle = '#fff';
    c.strokeRect(mx(this.camera) + 0.5, 0.5, mx(this.width) - 1, h - 1);
  }
}
