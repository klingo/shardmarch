/** Small pixel icons that stand in for words. */

const COLORS: Record<string, string> = {
  K: '#1a1423', W: '#f4f1ff', M: '#aab2c8', m: '#6d7590', R: '#ff5a5a', Y: '#ffd23f', y: '#b8862b',
  G: '#6fe06f', B: '#b07a4a', C: '#7cf0f0', P: '#c08cff', O: '#ff9a3c',
};

const ART: Record<string, string[]> = {
  // Attack types
  blade: ['.......WW', '......WWM', '.....WWM.', '....WWM..', '.y.WWM...', '..yWM....', '..Byy....', '.B..y....', 'B........'],
  pierce: ['.....WWWW', '......MWW', '.....B.MW', '....B...W', '...B.....', '..B......', 'MMB......', '.MM......', '..M......'],
  crush: ['..MMMMM..', '.MWWWWWm.', '.MWWWWWm.', '.MMMMMMm.', '....B....', '....B....', '....B....', '....B....', '....y....'],
  magic: ['....P....', '....P....', '..P.W.P..', '...PWP...', 'PPWWWWWPP', '...PWP...', '..P.W.P..', '....P....', '....P....'],
  // Armor types
  cloth: ['...PPP...', '..PW.WP..', '.PPPPPPP.', 'PP.PPP.PP', 'P..PPP..P', '...PyP...', '..PPPPP..', '..PPPPP..', '.PPPPPPP.'],
  leather: ['.BB...BB.', 'BBBB.BBBB', 'BBBBBBBBB', '..BByBB..', '..BBBBB..', '..BByBB..', '..BBBBB..', '..yyyyy..', '..BBBBB..'],
  plate: ['MMMMMMMMM', 'MWWWMMMMm', 'MWWMMMMMm', 'MWMMyMMMm', 'MMMyyyMMm', '.MMMyMMm.', '.MMMMMMm.', '..MMMMm..', '....m....'],
  stone: ['.........', '...MMM...', '..MWWMM..', '.MWMMMMm.', '.MMMmMMm.', 'MMmMMMMMm', 'MMMMMmMMm', 'mMMMMMMmm', '.mmmmmmm.'],
  fortified: ['M.M.M.M.M', 'MMMMMMMMM', 'MWMMMMMMm', '.MMMMMMm.', '.MMKKKMm.', '.MMKKKMm.', '.MKKKKKm.', 'MMKKKKKmm', '.........'],
  // Stats and upgrades
  hp: ['.........', '.RR...RR.', 'RWRR.RRRR', 'RRRRRRRRR', 'RRRRRRRRR', '.RRRRRRR.', '..RRRRR..', '...RRR...', '....R....'],
  attack: ['.......WW', '......WWM', '.....WWM.', '....WWM..', '.y.WWM...', '..yWM....', '..Byy....', '.B..y....', 'B........'],
  range: ['...RRR...', '.RR...RR.', '.R.WWW.R.', 'R.W...W.R', 'R.W.R.W.R', 'R.W...W.R', '.R.WWW.R.', '.RR...RR.', '...RRR...'],
  speed: ['...BBB...', '...BBB...', '...BBB...', 'W..BBB...', '...BBBB..', 'WW.BBBBBB', '...BBBBBB', 'W..yyyyyy', '.........'],
  attackSpeed: ['.........', 'O...O....', 'OO..OO...', '.OO..OO..', '..OO..OO.', '.OO..OO..', 'OO..OO...', 'O...O....', '.........'],
  dodge: ['.........', '....CCCC.', '.CC......', '......CC.', 'CCCCC....', '......CC.', '.CC......', '....CCCC.', '.........'],
  crit: ['....R....', '.R..R..R.', '..R.Y.R..', '...YYY...', 'RRYYWYYRR', '...YYY...', '..R.Y.R..', '.R..R..R.', '....R....'],
  regen: ['.........', '......GG.', '....GGGG.', '..GGGWGG.', '.GGGWGGG.', '.GGWGGG..', '.GWGGG...', '.W.......', 'W........'],
  heal: ['.........', '...GGG...', '...GWG...', '.GGGWGGG.', '.GWWWWWG.', '.GGGWGGG.', '...GWG...', '...GGG...', '.........'],
  splash: ['O...O...O', '.O..O..O.', '..O.Y.O..', '...YWY...', 'OOYWWWYOO', '...YWY...', '..O.Y.O..', '.O..O..O.', 'O...O...O'],
  spawnSpeed: ['.MMMMMMM.', '.MYYYYYM.', '..MYYYM..', '...MYM...', '....M....', '...MYM...', '..M.Y.M..', '.M.YYY.M.', '.MMMMMMM.'],
  twin: ['.........', '.CC...CC.', '.CC...CC.', '.........', 'CCCC.CCCC', 'CCCC.CCCC', '.CC...CC.', '.C.C.C.C.', '.........'],
  promote: ['....Y....', '...YYY...', '...YWY...', 'YYYYWYYYY', '.YYYYYYY.', '..YYYYY..', '.YYY.YYY.', '.YY...YY.', '.........'],
  income: ['...YYY...', '.YYWWYYy.', '.YWYYYYy.', 'YWYYyYYYy', 'YYYYyYYYy', 'YYYYyYYYy', '.YYYYYYy.', '.yYYYYyy.', '...yyy...'],
  count: ['...CCC...', '...CCC...', '...CCC...', '.........', '.CCCCCCC.', 'CCCCCCCCC', 'CC.CCC.CC', '...C.C...', '..CC.CC..'],
  carry: ['...BBB...', '....y....', '...BBB...', '..BBBBB..', '.BBCCCBB.', '.BCCWCCB.', '.BBCCCBB.', '.BBBBBBB.', '..BBBBB..'],
  thorns: ['....W....', '.W..M..W.', '..M.M.M..', '...MmM...', 'WMMmmmMMW', '...MmM...', '..M.M.M..', '.W..M..W.', '....W....'],
  targets: ['.W.....W.', 'WWW.W.WWW', '.M.WWW.M.', '.M..M..M.', '.M..M..M.', '.M..M..M.', '.M..M..M.', 'M.M.M.M.M', '.........'],
  sound: ['....W....', '...WW..C.', 'WWWWW...C', 'WWWWW.C.C', 'WWWWW.C.C', 'WWWWW.C.C', 'WWWWW...C', '...WW..C.', '....W....'],
  muted: ['R...W....', '.R.WW....', 'WWRWW....', 'WWWRW....', 'WWWWR....', 'WWWWWR...', 'WWWWW.R..', '...WW..R.', '....W...R'],
  demolish: ['.........', '.RR...RR.', '.RRR.RRR.', '..RRRRR..', '...RRR...', '..RRRRR..', '.RRR.RRR.', '.RR...RR.', '.........'],
  repair: ['.MMMMM...', 'MWWWWWM..', '.MMMMMM..', '....By...', '.....By..', '......By.', '.......By', '........B', '.........'],
  colossus: ['...PPP...', '...PCP...', 'PPPPPPPPP', 'PP.PCP.PP', 'PP.PPP.PP', 'P..PPP..P', '...P.P...', '..PP.PP..', '..PP.PP..'],
  well: ['....C....', '...CWC...', '...CWC...', '.C.CWC.C.', 'CWCCWCCWC', 'CWCCWCCWC', 'MMMMMMMMM', '.MmMMmMM.', '.MMMMMMM.'],
  crystal: ['....C....', '...CWC...', '...CWC...', '..CWWCC..', '..CWCCC..', '..CCCCC..', '...CCC...', '...CCC...', '....C....'],
  levelXp: ['.........', '....G....', '...GGG...', '..GGWGG..', '.GG.W.GG.', '....W....', '....G....', '....G....', '.........'],
  air: ['.........', 'WW.....WW', 'WWW...WWW', '.WWW.WWW.', '..WWWWW..', '...WMW...', '....M....', '.........', '.........'],
};

/** Which picture stands for an upgrade or research track, when the id differs. */
const ALIASES: Record<string, string> = { healPower: 'heal', healSpeed: 'attackSpeed', respawn: 'spawnSpeed', ward: 'plate', splashRadius: 'splash', gatherers: 'count', airDamage: 'air' };

const cache = new Map<string, string>();

function url(name: string): string | null {
  const rows = ART[ALIASES[name] ?? name];
  if (!rows) return null;
  let found = cache.get(name);
  if (!found) {
    const canvas = document.createElement('canvas');
    // Drawn large and scaled down smoothly, so the display size need not be a multiple of 9.
    const px = 8;
    canvas.width = canvas.height = 9 * px;
    const ctx = canvas.getContext('2d')!;
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === '.') continue;
        ctx.fillStyle = COLORS[row[x]];
        ctx.fillRect(x * px, y * px, px, px);
      }
    });
    cache.set(name, (found = canvas.toDataURL()));
  }
  return found;
}

/** Markup for an icon, falling back to the label for names without a picture. */
export function icon(name: string, label = name): string {
  const src = url(name);
  return src ? `<img class="icon" src="${src}" alt="${label}" />` : `<span>${label}</span>`;
}
