/** Visible signs of perks, research, upgrades and promotion. */
import type { FactionDef, UnitLook, UpgradeDef } from '../data/types';
import type { Structure, Unit } from '../sim/types';
import { PALETTE as P } from './sprites';

type Ctx = CanvasRenderingContext2D;

export interface Look extends UnitLook {
  swap: Record<string, string>;
  /** Research decorations and their level. */
  research: Record<string, number>;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  ground: number;
  facing: 1 | -1;
  id: number;
  moving: boolean;
  clock: number;
}

/** Bronze, silver and gold for research levels 1 to 3. */
const TIER = ['#c77b45', '#dfe6f0', '#ffd23f'];
const tier = (level: number) => TIER[Math.min(level, TIER.length) - 1];

export function unitLook(faction: FactionDef, unit: Unit): Look {
  const look: Look = { swap: {}, research: {} };
  for (const id of unit.perks) {
    const perk = faction.perks[id].look;
    if (!perk) continue;
    Object.assign(look, { ...perk, swap: { ...look.swap, ...perk.swap } });
  }
  for (const track of faction.research.units[unit.type] ?? []) {
    const level = unit.research?.[track] ?? 0;
    const name = faction.research.tracks[track].look;
    if (level && name) look.research[name] = level;
  }
  return look;
}

const rect = (c: Ctx, color: string, x: number, y: number, w: number, h: number) => {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), w, h);
};

export function drawBehindUnit(c: Ctx, look: Look, b: Box) {
  const back = b.facing === 1 ? b.x : b.x + b.w;
  if (look.cape) {
    const flutter = b.moving ? Math.floor(b.clock * 8 + b.id) % 2 : 0;
    rect(c, P.K, back - (b.facing === 1 ? 2 : 1) - flutter * b.facing, b.y + b.h * 0.35, 4, Math.round(b.h * 0.45));
    rect(c, look.cape, back - (b.facing === 1 ? 1 : 2) - flutter * b.facing, b.y + b.h * 0.38, 3, Math.round(b.h * 0.38));
  }
  if (look.research.dust && b.moving) {
    for (let i = 0; i < look.research.dust; i++) {
      const phase = (b.clock * 3 + i / 3 + b.id * 0.3) % 1;
      rect(c, '#d9c9a0', back - b.facing * (2 + phase * 7), b.ground - i * 2, 2, 1);
    }
  }
  // A faint double image for better reflexes.
  if (look.research.ghost) rect(c, `rgba(190,200,255,${0.12 * look.research.ghost})`, b.x - b.facing * 3, b.y + 2, b.w, b.h - 4);
}

export function drawUnitDecor(c: Ctx, look: Look, b: Box) {
  const middle = b.x + b.w / 2;
  const front = b.facing === 1 ? b.x + b.w - 2 : b.x + 1;
  const { research } = look;
  if (research.armband) {
    rect(c, P.K, middle - 3, b.y + b.h * 0.58 - 1, 6, 4);
    rect(c, tier(research.armband), middle - 2, b.y + b.h * 0.58, 4, 2);
  }
  if (research.weapon) {
    rect(c, tier(research.weapon), front, b.y + b.h * 0.3, 2, 2);
    rect(c, tier(research.weapon), front, b.y + b.h * 0.3 - 3, 1, research.weapon);
  }
  if (research.pennant) {
    rect(c, P.w, middle - b.facing * 3, b.y - 4, 1, 5);
    rect(c, tier(research.pennant), middle - b.facing * 3 + (b.facing === 1 ? -3 : 1), b.y - 4, 3, 2);
  }
  if (research.eye && Math.floor(b.clock * 2 + b.id) % 3 === 0) rect(c, '#ff4040', middle + b.facing * 2, b.y + b.h * 0.22, 2, 1);
  if (research.sparks && Math.floor(b.clock * 9 + b.id) % 4 === 0) rect(c, tier(research.sparks), front + b.facing, b.y + b.h * 0.5, 2, 2);
  if (research.orbs) {
    for (let i = 0; i < research.orbs; i++) {
      const a = b.clock * 3 + (i * Math.PI * 2) / research.orbs;
      rect(c, '#ff9a3c', middle + Math.cos(a) * (b.w / 2 + 2), b.y + 4 + Math.sin(a) * 3, 2, 2);
    }
  }
  if (research.halo || look.halo) {
    const color = look.halo ?? tier(research.halo);
    rect(c, color, middle - 2, b.y - 3, 5, 1);
    rect(c, color, middle - 3, b.y - 2, 1, 1);
    rect(c, color, middle + 3, b.y - 2, 1, 1);
  }
  if (look.plume) {
    rect(c, P.K, middle - 2, b.y - 3, 4, 4);
    rect(c, look.plume, middle - 1, b.y - 2, 2, 3);
  }
  if (look.spikes) {
    const back = b.facing === 1 ? b.x : b.x + b.w - 1;
    for (let i = 0; i < 3; i++) rect(c, look.spikes, back - b.facing, b.y + b.h * 0.35 + i * 3, 2, 1);
  }
  if (look.glint) {
    const flicker = Math.floor(b.clock * 10 + b.id) % 2;
    rect(c, look.glint, front, b.y + b.h * 0.3 - 2 - flicker, 2, 3 + flicker);
    rect(c, look.glint, front - 1, b.y + b.h * 0.3 - 1, 4, 1);
  }
  const motes = look.motes ?? (research.motes ? '#7dff8a' : undefined);
  if (motes) {
    for (let i = 0; i < 2; i++) {
      const phase = (b.clock * 0.8 + i / 2 + b.id * 0.37) % 1;
      rect(c, motes, b.x + 2 + i * (b.w - 5), b.ground - phase * b.h, 1, 2);
    }
  }
}

const DIGITS: Record<string, string> = {
  '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001011001111', '4': '101101111001001',
  '5': '111100111001111', '6': '111100111101111', '7': '111001001010010', '8': '111101111101111', '9': '111101111001111',
  '/': '001001010100100', '+': '000010111010000',
};

/** A small count such as "2/3", centred above a point. */
export function drawNumbers(c: Ctx, text: string, x: number, y: number, color: string) {
  const left = x - Math.floor((text.length * 4 - 1) / 2);
  rect(c, P.K, left - 2, y - 2, text.length * 4 + 3, 9);
  [...text].forEach((ch, i) => {
    for (let n = 0; n < 15; n++) if (DIGITS[ch]?.[n] === '1') rect(c, color, left + i * 4 + (n % 3), y + Math.floor(n / 3), 1, 1);
  });
}

/** Marks a promoted unit. */
export function drawStar(c: Ctx, x: number, y: number) {
  const rows = ['...K...', '..KYK..', 'KKKYKKK', 'KYYYYYK', '.KYYYK.', '.KYKYK.', '.KK.KK.'];
  rows.forEach((row, dy) => {
    for (let dx = 0; dx < row.length; dx++) if (row[dx] !== '.') rect(c, row[dx] === 'K' ? P.K : P.Y, x - 3 + dx, y - 3 + dy, 1, 1);
  });
}

interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** One small addition per upgrade level, so a building's strength can be read at a glance. */
const DECOR: Record<string, (c: Ctx, f: Frame, level: number, team: [string, string], clock: number) => void> = {
  // Iron rivets on the corners.
  bands(c, f, level) {
    for (let i = 0; i < level; i++) {
      for (const x of [f.x + 1, f.x + f.w - 4]) {
        const y = f.y + f.h - 6 - i * 5;
        rect(c, P.K, x, y, 3, 3);
        rect(c, P.M, x + 1, y + 1, 1, 1);
      }
    }
  },
  well(c, f) {
    for (const [dx, h] of [[0, 9], [4, 13], [8, 7]]) {
      rect(c, P.K, f.x + f.w - 2 + dx - 1, f.y + f.h - h - 1, 5, h + 2);
      rect(c, P.C, f.x + f.w - 2 + dx, f.y + f.h - h, 3, h);
    }
  },
  smoke(c, f, level, _team, clock) {
    for (let i = 0; i < level * 2; i++) {
      const phase = (clock * 0.5 + i / (level * 2)) % 1;
      c.globalAlpha = 0.7 * (1 - phase);
      rect(c, '#e8e4ee', f.x + f.w * 0.75 + Math.sin(phase * 6 + i) * 2, f.y + 6 - phase * 14, 3, 3);
    }
    c.globalAlpha = 1;
  },
  banner(c, f, level, team) {
    for (let i = 0; i < level; i++) {
      const x = f.x + 1 + i * 6;
      rect(c, P.K, x - 1, f.y + f.h * 0.5 - 1, 6, 10);
      rect(c, team[0], x, f.y + f.h * 0.5, 4, 6);
      rect(c, team[1], x + 1, f.y + f.h * 0.5 + 6, 2, 2);
    }
  },
  // Golden weapon racks by the door; stars are reserved for promoted units.
  gilding(c, f, level) {
    for (let i = 0; i < level; i++) {
      const x = f.x + f.w - 4 - i * 4;
      rect(c, P.K, x - 1, f.y + f.h - 10, 3, 11);
      rect(c, P.G, x, f.y + f.h - 9, 1, 9);
      rect(c, P.Y, x, f.y + f.h - 11, 1, 3);
    }
  },
  goldpile(c, f, level) {
    for (let i = 0; i < level; i++) {
      const x = f.x - 2 + i * 7;
      rect(c, P.K, x - 1, f.y + f.h - 5, 8, 6);
      rect(c, P.G, x, f.y + f.h - 3, 6, 3);
      rect(c, P.Y, x + 1, f.y + f.h - 4, 3, 2);
    }
  },
  crates(c, f, level) {
    for (let i = 0; i < level; i++) {
      const x = f.x + f.w - 7 - i * 8;
      rect(c, P.K, x - 1, f.y + f.h - 6, 8, 7);
      rect(c, P.W, x, f.y + f.h - 5, 6, 5);
      rect(c, P.w, x, f.y + f.h - 3, 6, 1);
    }
  },
  brazier(c, f, level, _team, clock) {
    for (let i = 0; i < level; i++) {
      const x = i % 2 ? f.x + f.w - 3 - (i >> 1) * 6 : f.x - 1 + (i >> 1) * 6;
      const flame = Math.floor(clock * 8 + i) % 2;
      rect(c, P.K, x - 1, f.y + f.h - 7, 6, 8);
      rect(c, P.D, x, f.y + f.h - 4, 4, 4);
      rect(c, P.O, x, f.y + f.h - 8 - flame, 4, 4 + flame);
      rect(c, P.Y, x + 1, f.y + f.h - 6, 2, 2);
    }
  },
  flags(c, f, level, team) {
    for (let i = 0; i < level; i++) {
      const x = f.x + 2 + i * ((f.w - 6) / 2);
      rect(c, P.w, x, f.y - 5, 1, 9);
      rect(c, team[0], x + 1, f.y - 5, 5, 3);
    }
  },
  slits(c, f, level) {
    for (let i = 0; i < level; i++) {
      const x = f.x + f.w / 2 - 5 + i * 4;
      rect(c, P.K, x, f.y + f.h * 0.68, 3, 6);
      rect(c, P.Y, x + 1, f.y + f.h * 0.68 + 1, 1, 3);
    }
  },
  spikes(c, f, level) {
    for (let x = 0; x < f.w - 2; x += 8 - level * 2 + 1) {
      rect(c, P.K, f.x + x, f.y + f.h - 3, 3, 4);
      rect(c, P.M, f.x + x + 1, f.y + f.h - 3 - level, 1, level + 2);
    }
  },
};

export function drawStructureUpgrades(
  c: Ctx,
  s: Structure,
  upgrades: Record<string, UpgradeDef>,
  frame: Frame,
  team: [string, string],
  clock: number,
) {
  for (const [id, def] of Object.entries(upgrades)) {
    const level = s.upgrades[id] ?? 0;
    if (level && def.look) DECOR[def.look]?.(c, frame, level, team, clock);
  }
}
