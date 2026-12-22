/**
 * Original pixel art, defined as character grids. Every sprite faces right.
 * "T" and "t" are replaced by the team colours.
 */
export const PALETTE: Record<string, string> = {
  K: '#1a1423', S: '#f0b98d', s: '#c4815f', M: '#d8dee9', m: '#8b93a8', D: '#565c70',
  W: '#a8713f', w: '#6e4527', G: '#f4c542', g: '#b8862b', R: '#d8483f', O: '#f08030', Y: '#ffe27a',
  P: '#8e5bd0', p: '#543389', C: '#7cf0f0', c: '#2f9db5', N: '#a7a3b5', n: '#6f6a82',
  F: '#9a9aa6', f: '#62626e', B: '#7a5236', b: '#4f3422', H: '#ffffff', E: '#e8dcc0',
};

interface UnitArt {
  body: string[];
  /** Two walking frames drawn below the body. */
  legs: [string[], string[]];
  /** Pixels above the feet at which its shots leave. */
  launch?: number;
}

const UNIT_ART: Record<string, UnitArt> = {
  footman: {
    body: [
      '....KKK.....',
      '...KMMMK..K.',
      '...KMMMK.KMK',
      '...KSSSK.KMK',
      '..KTTTTKKMK.',
      '.KMKTTTTGGK.',
      '.KMKTTTSK...',
      '.KMKtTTK....',
      '..K.KGGK....',
    ],
    legs: [['...Km.mK....', '...KK.KK....'], ['..Km...mK...', '..KK...KK...']],
  },
  shieldbearer: {
    body: [
      '....KKKK......',
      '...KMMMMK.....',
      '...KMKKMK.KKK.',
      '...KMMMMKKMMMK',
      '..KKTTTTKKMTMK',
      '.KmKTTTTTKTTTK',
      '.KwKTTTTKKTGTK',
      '.KwKtTTTKKTTTK',
      '..K.KTTTKKMTMK',
      '....KGGGK.KMK.',
    ],
    legs: [['....Km.mK..K..', '....KK.KK.....'], ['...Km...mK.K..', '...KK...KK....']],
  },
  archer: {
    launch: 4,
    body: [
      '....KKK.....',
      '...KTTTK.KK.',
      '..KTTSSK.KWK',
      '..KtKSSK.KHWK',
      '..KWKTTKKSSWK',
      '..KWKTTTTKHWK',
      '...KKtTK.KHWK',
      '....KBBK.KWK.',
      '....KBBK.KK..',
    ],
    legs: [['...Kb.bK.....', '...KK.KK.....'], ['..Kb...bK....', '..KK...KK....']],
  },
  wolf: {
    body: [
      '..........K.K.',
      '.........KFKFK',
      '.K.......KFFFK',
      'KFK.....KFFRFK',
      'KFFKKKKKKFFFFFK',
      '.KFFFFFFFFFKHHK',
      '..KfFTTTFFFK...',
      '..KfffffffFK...',
    ],
    legs: [['..KfK..KfK.....', '..KK....KK.....'], ['.KfK....KfK....', '.KK......KK....']],
  },
  cleric: {
    body: [
      '....KKK..KGK',
      '...KHHHK.GGG',
      '...KHSSK.KGK',
      '...KHSSK..W.',
      '..KHHGHHKSW.',
      '..KHGGGHKKW.',
      '..KHHGHHK.W.',
      '.KTHHHHHTKW.',
    ],
    legs: [['.KTTHHHTTKW.', '..KK...KK.W.'], ['.KTTHHHTTKW.', '...KK.KK..W.']],
  },
  pyromancer: {
    launch: 6,
    body: [
      '.....K......',
      '....KPK...O.',
      '...KPPPK.OYO',
      '..KpPPPpK.O.',
      '...KSKSK..W.',
      '..KPPTPPKSW.',
      '.KPPPTPPKKW.',
      '.KPPPGPPPKW.',
    ],
    legs: [['.KpPPPPPpKW.', '..KK...KK.W.'], ['.KpPPPPPpKW.', '...KK.KK..W.']],
  },
  golem: {
    body: [
      '........KKKK........',
      '.......KNNNNK.......',
      '.......KNCNCK.......',
      '....KKKKNNNNKKKK....',
      '...KNNNKnnnnKNNNK.C.',
      '..KNCNNNKKKKNNNNNKCC',
      '..KNNNNNNCCNNNNNNNK.',
      '.KNNnKNNCccCNNKnNNNK',
      '.KNNK.KNNCCNNK.KNNNK',
      '.KNNK.KnNNNNnK.KNNNK',
      'KNNNNKKnnnnnnKKNNNNK',
      'KNNNNK.KKKKKK.KNNNNK',
      '.KKKK.........KKKKK.',
    ],
    legs: [
      ['.....KNNK..KNNK.....', '.....KnnK..KnnK.....', '.....KKKK..KKKK.....'],
      ['....KNNK....KNNK....', '....KnnK....KnnK....', '....KKKK....KKKK....'],
    ],
  },
  gryphon: {
    launch: 7,
    body: [
      '............KKK.......',
      '...........KMMMK......',
      '...........KSSK..M....',
      '..........KTTTKKMK....',
      '...........KTTMKKKK...',
      '.KK......KBBTTBKEEEKK.',
      'KBBKKKKKKBBBBBBKEEKEYK',
      '.KBBBBBBBBBBBBBKEEEKYYK',
      '..KKbBBBBBBBBBKKKKK.K.',
      '....KbbBBBBbbK........',
    ],
    legs: [['.....KY.K.KY..........', '.....KK...KK..........'], ['....KY.....KY.........', '....KK.....KK.........']],
  },
  gatherer: {
    body: [
      '...KKK....',
      '..KGGGK...',
      '..KKSSK...',
      '.KCKSSK...',
      'KCcCKTTK..',
      'KcCKKTTSK.',
      '.KK.KtTK..',
      '....KBBK..',
    ],
    legs: [['...Kb.bK..', '...KK.KK..'], ['..Kb...bK.', '..KK...KK.']],
  },
  shardling: {
    body: [
      '....K..K...',
      '...KCKKCK..',
      '..KCPPPPCK.',
      '.KPPPPPPPPK',
      'KpPPPPCPCPK',
      'KpPPPPPPPPK',
      '.KppPPPHKHK',
      '..KpppPPPK.',
    ],
    legs: [['..KpK.KpK..', '..KK..KK...'], ['.KpK...KpK.', '.KK.....KK.']],
  },
  spitter: {
    launch: 5,
    body: [
      '...KKKK....',
      '..KPPPPK...',
      '.KPPCCPPK..',
      '.KPCHKCPKK.',
      '.KPPCCPPKCK',
      '..KPPPPKCCK',
      '...KppK.KK.',
      '..KppppK...',
      '.KppKKppK..',
    ],
    legs: [['.KpK..KpK..', '.KK....KK..'], ['..KpKKpK...', '..KK..KK...']],
  },
  brute: {
    body: [
      '....K.....K.....',
      '...KCK...KCK....',
      '...KCCKKKCCK....',
      '..KpCPPPPPCpK...',
      '.KpPPPPPPPPPpK..',
      'KpPPPPPCKPCKPpK.',
      'KpPPKPPPPPPPKPpK',
      'KpPPKPPKHKHKKPpK',
      'KCPPKpPPPPPpKPCK',
      'KCCKKpPPCPPpKCCK',
      '.KK.KppPPPppKKK.',
    ],
    legs: [['...KppK.KppK....', '...KKKK.KKKK....'], ['..KppK...KppK...', '..KKKK...KKKK...']],
  },
};

export const launchHeight = (name: string) => UNIT_ART[name]?.launch ?? 8;

/** Wings are drawn separately so they can flap. */
const WING: [string[], string[]] = [
  ['KK.......', 'KEEK.....', '.KEEEK...', '..KEEEEK.', '...KBBEEK', '....KKBBK'],
  ['....KKBBK', '...KBBEEK', '..KEEEEK.', '.KEEEK...', 'KEEK.....', 'KK.......'],
];

export interface Sprite {
  frames: HTMLCanvasElement[];
  width: number;
  height: number;
}

const cache = new Map<string, Sprite>();

function paint(ctx: CanvasRenderingContext2D, rows: string[], dx: number, dy: number, team: [string, string], swap: Record<string, string>) {
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      ctx.fillStyle = ch === 'T' ? team[0] : ch === 't' ? team[1] : (swap[ch] ?? PALETTE[ch] ?? '#f0f');
      ctx.fillRect(dx + x, dy + y, 1, 1);
    }
  });
}

export function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext('2d')!];
}

/** Mirrored copy, used for the right-hand side. */
export function mirror(source: HTMLCanvasElement): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(source.width, source.height);
  ctx.translate(source.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(source, 0, 0);
  return canvas;
}

/**
 * Sprite for a unit. Unknown names (a new faction without art yet) get a
 * labelled placeholder.
 */
export function unitSprite(name: string, team: [string, string], flip: boolean, swap: Record<string, string> = {}): Sprite {
  const key = `${name}|${team[0]}|${flip}|${Object.entries(swap).join()}`;
  let sprite = cache.get(key);
  if (sprite) return sprite;

  const art = UNIT_ART[name];
  if (!art) {
    const [canvas, ctx] = makeCanvas(10, 12);
    ctx.fillStyle = PALETTE.K;
    ctx.fillRect(0, 0, 10, 12);
    ctx.fillStyle = team[0];
    ctx.fillRect(1, 1, 8, 10);
    ctx.fillStyle = '#fff';
    ctx.font = '8px monospace';
    ctx.fillText(name.charAt(0).toUpperCase(), 3, 9);
    sprite = { frames: [canvas, canvas], width: 10, height: 12 };
  } else {
    const flying = name === 'gryphon';
    const rows = [...art.body, ...art.legs[0]];
    const width = Math.max(...rows.map((r) => r.length), ...art.legs[1].map((r) => r.length));
    const lift = flying ? 4 : 0;
    const height = rows.length + lift;
    const frames = art.legs.map((legs, i) => {
      const [canvas, ctx] = makeCanvas(width, height);
      paint(ctx, [...art.body, ...legs], 0, lift, team, swap);
      if (flying) paint(ctx, WING[i], 2, i === 0 ? 4 : 9, team, swap);
      return flip ? mirror(canvas) : canvas;
    });
    sprite = { frames, width, height };
  }
  cache.set(key, sprite);
  return sprite;
}
