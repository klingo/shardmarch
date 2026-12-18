/** Buildings are painted with rectangles, one small drawing function each. */
import { makeCanvas, mirror, PALETTE as P } from './sprites';

type Team = [string, string];
type Ctx = CanvasRenderingContext2D;

const box = (c: Ctx, color: string, x: number, y: number, w: number, h: number) => {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
};
/** A filled rectangle with a dark outline. */
const block = (c: Ctx, color: string, x: number, y: number, w: number, h: number) => {
  box(c, P.K, x - 1, y - 1, w + 2, h + 2);
  box(c, color, x, y, w, h);
};
/** A stepped roof or peak with its base at y. */
const roof = (c: Ctx, color: string, shade: string, cx: number, y: number, half: number, height: number) => {
  for (let i = 0; i <= height; i++) {
    const w = Math.max(1, Math.round((half * (height - i)) / height));
    box(c, P.K, cx - w - 1, y - i - 1, w * 2 + 2, 2);
  }
  for (let i = 0; i < height; i++) {
    const w = Math.max(1, Math.round((half * (height - i)) / height));
    box(c, color, cx - w, y - i, w, 1);
    box(c, shade, cx, y - i, w, 1);
  }
};
const flag = (c: Ctx, team: Team, x: number, y: number) => {
  box(c, P.w, x, y, 1, 10);
  box(c, team[0], x + 1, y, 7, 4);
  box(c, team[1], x + 1, y + 3, 5, 2);
};
/** Stone courses, to break up flat walls. */
const bricks = (c: Ctx, color: string, x: number, y: number, w: number, h: number) => {
  for (let row = 0; row * 4 < h - 2; row++) {
    for (let col = (row % 2) * 3 + 2; col < w - 3; col += 8) box(c, color, x + col, y + 2 + row * 4, 3, 1);
  }
};

interface Art {
  width: number;
  height: number;
  draw: (c: Ctx, team: Team) => void;
}

const ART: Record<string, Art> = {
  barracks: {
    width: 36, height: 34,
    draw(c, t) {
      block(c, P.W, 4, 18, 28, 15);
      bricks(c, P.w, 4, 18, 28, 15);
      roof(c, t[0], t[1], 18, 18, 17, 10);
      block(c, P.b, 14, 23, 8, 10);
      box(c, P.M, 7, 22, 2, 8); box(c, P.g, 5, 28, 6, 1);
      box(c, P.M, 27, 22, 2, 8); box(c, P.g, 25, 28, 6, 1);
      flag(c, t, 18, 0);
    },
  },
  bulwark: {
    width: 36, height: 34,
    draw(c, t) {
      block(c, P.N, 3, 14, 30, 19);
      bricks(c, P.n, 3, 14, 30, 19);
      for (let x = 3; x < 33; x += 8) block(c, P.N, x, 9, 5, 5);
      block(c, P.b, 14, 24, 8, 9);
      block(c, t[0], 13, 15, 10, 7);
      box(c, t[0], 15, 22, 6, 2);
      box(c, P.G, 17, 16, 2, 6); box(c, P.G, 15, 18, 6, 2);
    },
  },
  range: {
    width: 36, height: 34,
    draw(c, t) {
      block(c, P.W, 3, 19, 18, 14);
      roof(c, t[0], t[1], 12, 19, 12, 9);
      block(c, P.b, 8, 25, 6, 8);
      box(c, P.w, 27, 24, 2, 9); box(c, P.w, 31, 24, 2, 9);
      block(c, P.E, 25, 15, 10, 10);
      box(c, P.R, 27, 17, 6, 6); box(c, P.E, 28, 18, 4, 4); box(c, P.R, 29, 19, 2, 2);
      box(c, P.w, 22, 19, 9, 1); box(c, P.M, 30, 19, 2, 1);
    },
  },
  den: {
    width: 36, height: 30,
    draw(c, t) {
      block(c, P.n, 4, 17, 28, 12);
      block(c, P.N, 8, 11, 19, 8);
      block(c, P.n, 13, 7, 10, 5);
      block(c, P.K, 11, 19, 14, 10);
      box(c, P.R, 14, 22, 2, 2); box(c, P.R, 20, 22, 2, 2);
      box(c, P.E, 13, 19, 2, 4); box(c, P.E, 21, 19, 2, 4);
      flag(c, t, 25, 1);
    },
  },
  chapel: {
    width: 34, height: 42,
    draw(c, t) {
      block(c, P.E, 4, 25, 26, 16);
      roof(c, t[0], t[1], 17, 25, 15, 9);
      block(c, P.E, 13, 11, 8, 8);
      roof(c, t[0], t[1], 17, 11, 6, 6);
      box(c, P.G, 16, 0, 2, 6); box(c, P.G, 14, 2, 6, 2);
      block(c, P.b, 14, 33, 6, 8);
      box(c, P.C, 7, 29, 3, 6); box(c, P.C, 24, 29, 3, 6);
      box(c, P.Y, 16, 13, 2, 4);
    },
  },
  magetower: {
    width: 30, height: 46,
    draw(c, t) {
      block(c, P.N, 9, 18, 12, 27);
      bricks(c, P.n, 9, 18, 12, 27);
      block(c, P.n, 6, 15, 18, 4);
      roof(c, P.P, P.p, 15, 14, 11, 12);
      box(c, t[0], 10, 24, 10, 2);
      block(c, P.b, 12, 37, 6, 8);
      box(c, P.O, 13, 28, 4, 5); box(c, P.Y, 14, 29, 2, 3);
      box(c, P.C, 25, 8, 3, 3); box(c, P.c, 3, 12, 3, 3);
    },
  },
  forge: {
    width: 38, height: 36,
    draw(c, t) {
      block(c, P.D, 3, 18, 30, 17);
      bricks(c, P.n, 3, 18, 30, 17);
      block(c, P.n, 5, 5, 7, 13);
      box(c, P.N, 6, 0, 4, 3); box(c, P.m, 9, 2, 4, 2);
      block(c, t[0], 2, 14, 32, 4);
      block(c, P.K, 9, 23, 13, 12);
      box(c, P.O, 11, 28, 9, 7); box(c, P.Y, 13, 31, 5, 4);
      box(c, P.C, 26, 23, 4, 7); box(c, P.c, 29, 26, 3, 6);
    },
  },
  aviary: {
    width: 36, height: 42,
    draw(c, t) {
      block(c, P.W, 14, 18, 8, 23);
      bricks(c, P.w, 14, 18, 8, 23);
      block(c, P.w, 4, 17, 28, 4);
      for (let x = 6; x < 31; x += 6) box(c, P.K, x, 9, 1, 8);
      roof(c, t[0], t[1], 18, 8, 16, 7);
      box(c, P.E, 9, 12, 6, 3); box(c, P.B, 15, 11, 8, 5); box(c, P.E, 22, 9, 4, 4); box(c, P.Y, 26, 11, 2, 2);
    },
  },
  lodge: {
    width: 36, height: 32,
    draw(c, t) {
      block(c, P.B, 3, 17, 22, 14);
      bricks(c, P.b, 3, 17, 22, 14);
      roof(c, t[0], t[1], 14, 17, 14, 9);
      block(c, P.K, 9, 22, 9, 9);
      for (const [x, y, h] of [[27, 20, 11], [31, 24, 7], [24, 25, 6]]) {
        block(c, P.c, x, y, 3, h);
        box(c, P.C, x, y, 1, h - 1);
      }
    },
  },
  mine: {
    width: 34, height: 30,
    draw(c, t) {
      block(c, P.n, 3, 12, 28, 17);
      block(c, P.n, 7, 7, 19, 6);
      block(c, P.K, 10, 16, 14, 13);
      box(c, P.W, 9, 15, 16, 2); box(c, P.W, 9, 15, 2, 14); box(c, P.W, 23, 15, 2, 14);
      for (const [x, y] of [[5, 25], [27, 22], [26, 26], [15, 9]]) {
        box(c, P.G, x, y, 3, 2);
        box(c, P.Y, x, y, 1, 1);
      }
      flag(c, t, 17, 0);
    },
  },
  arrowtower: {
    width: 22, height: 44,
    draw(c, t) {
      block(c, P.W, 6, 18, 10, 25);
      bricks(c, P.w, 6, 18, 10, 25);
      block(c, P.w, 3, 14, 16, 5);
      block(c, P.E, 8, 8, 6, 6);
      roof(c, t[0], t[1], 11, 7, 10, 6);
      box(c, P.K, 10, 10, 2, 2);
      box(c, t[0], 8, 24, 6, 8); box(c, t[1], 8, 31, 6, 2);
    },
  },
  arcanetower: {
    width: 22, height: 46,
    draw(c, t) {
      block(c, P.N, 6, 20, 10, 25);
      bricks(c, P.n, 6, 20, 10, 25);
      block(c, P.n, 3, 16, 16, 5);
      block(c, P.n, 3, 11, 3, 5); block(c, P.n, 16, 11, 3, 5);
      block(c, P.P, 8, 3, 6, 9);
      box(c, P.H, 9, 5, 2, 3); box(c, P.p, 8, 9, 6, 3);
      box(c, t[0], 8, 26, 6, 8); box(c, t[1], 8, 33, 6, 2);
    },
  },
  keep: {
    width: 62, height: 76,
    draw(c, t) {
      block(c, P.N, 6, 38, 50, 37);
      bricks(c, P.n, 6, 38, 50, 37);
      for (let x = 6; x < 56; x += 9) block(c, P.N, x, 33, 6, 5);
      for (const x of [3, 45]) {
        block(c, P.N, x, 24, 14, 51);
        bricks(c, P.n, x, 24, 14, 51);
        block(c, P.n, x - 1, 21, 16, 4);
        roof(c, t[0], t[1], x + 7, 20, 10, 12);
        box(c, P.K, x + 6, 32, 3, 6);
      }
      block(c, P.N, 21, 20, 20, 19);
      bricks(c, P.n, 21, 20, 20, 19);
      roof(c, t[0], t[1], 31, 19, 14, 11);
      box(c, P.K, 29, 25, 5, 7); box(c, P.Y, 30, 26, 3, 5);
      block(c, P.b, 23, 56, 16, 19);
      box(c, P.w, 26, 58, 2, 17); box(c, P.w, 34, 58, 2, 17);
      block(c, t[0], 25, 42, 12, 10);
      box(c, P.G, 30, 44, 2, 6); box(c, P.G, 28, 46, 6, 2);
      flag(c, t, 31, 0);
    },
  },
};

const cache = new Map<string, HTMLCanvasElement>();

export function buildingSprite(name: string, team: Team, flip: boolean): HTMLCanvasElement {
  const key = `${name}|${team[0]}|${flip}`;
  let canvas = cache.get(key);
  if (canvas) return canvas;
  const art = ART[name];
  if (art) {
    const [made, ctx] = makeCanvas(art.width, art.height);
    art.draw(ctx, team);
    canvas = flip ? mirror(made) : made;
  } else {
    // Placeholder for buildings that have no art yet.
    const [made, ctx] = makeCanvas(30, 30);
    block(ctx, team[0], 2, 8, 26, 21);
    ctx.fillStyle = '#fff';
    ctx.font = '12px monospace';
    ctx.fillText(name.charAt(0).toUpperCase(), 11, 23);
    canvas = made;
  }
  cache.set(key, canvas);
  return canvas;
}
