/** Summarises a match log downloaded from the game: npm run replay -- <file> */
import { readFileSync } from 'node:fs';
import { loadGameData } from '../src/data/node';
import { type MatchLog, replay } from '../src/replay';
import { farCrystalsLocked } from '../src/sim/invasion';
import { sideX } from '../src/sim/layout';
import { isCivilian, type Side } from '../src/sim/types';

const log = JSON.parse(readFileSync(process.argv[2], 'utf8')) as MatchLog;
const data = loadGameData({ invasion: { start: log.invasionStart }, rules: { pacing: { hardEnd: log.hardEnd } } });
const faction = data.factions[log.faction];
const minute = 60 * data.rules.tickRate;
const clock = (tick: number) => `${Math.floor(tick / minute)}:${String(Math.floor((tick % minute) / data.rules.tickRate)).padStart(2, '0')}`;

console.log(`${log.build} · ${log.difficulty} · invasion at ${log.invasionStart / 60} min\n`);
console.log('min | gold/min you:foe | crystals/min you:foe | gatherers you (lost) | army value you:foe | front | keep % you:foe | crystals locked');

const before = { gold: [0, 0], crystals: [0, 0] };
let lost = 0;
const notes: string[] = [];
const game = replay(data, log, (g) => {
  for (const e of g.events) {
    if (e.type === 'death' && e.side === 0 && e.unit === 'gatherer') lost++;
    if (e.type === 'destroyed') notes.push(`${clock(g.tick)} ${e.side === 0 ? 'you' : 'enemy'} lost a ${e.kind}`);
    if (e.type === 'claim') notes.push(`${clock(g.tick)} ${e.side === 0 ? 'you' : 'enemy'} claimed the monsters (stage ${e.stage})`);
    if (e.type === 'wave') notes.push(`${clock(g.tick)} monsters level ${e.wave}`);
  }
  if (g.tick % minute) return;
  const sides = [0, 1] as const;
  const gained = (what: 'gold' | 'crystals', side: Side) => {
    const total = what === 'gold' ? g.sides[side].stats.goldEarned : g.sides[side].stats.crystalsEarned;
    const n = Math.round(total - before[what][side]);
    before[what][side] = total;
    return n;
  };
  const army = (side: Side) => g.units.filter((u) => u.side === side && !isCivilian(u));
  const value = (side: Side) => Math.round(army(side).reduce((n, u) => n + faction.units[u.type].value, 0));
  // Where your army stands: 0% is your keep, 100% the enemy's.
  const xs = army(0).map((u) => u.x).sort((a, b) => b - a).slice(0, 8);
  const home = sideX(data, 0, data.rules.field.keepX);
  const front = xs.length ? Math.round(((xs.reduce((a, b) => a + b, 0) / xs.length - home) / (data.rules.field.width - 2 * home)) * 100) : 0;
  const keep = (side: Side) => Math.round((g.sides[side].keep.hp / g.sides[side].keep.maxHp) * 100);
  console.log(
    [
      String(g.tick / minute).padStart(3),
      sides.map((s) => gained('gold', s)).join(':'),
      sides.map((s) => gained('crystals', s)).join(':'),
      `${g.units.filter((u) => u.side === 0 && u.gather).length} (${lost})`,
      sides.map(value).join(':'),
      `${front}%`,
      sides.map(keep).join(':'),
      farCrystalsLocked(g, 0) ? 'yes' : '',
    ].join(' | '),
  );
  lost = 0;
});

console.log(`\nResult: ${game.winner === 0 ? 'you won' : game.winner === 1 ? 'the enemy won' : 'unfinished'} at ${clock(game.tick)}\n`);
console.log(notes.join('\n'));
console.log('\nYour decisions');
for (const [tick, side, c] of log.commands) {
  if (side !== 0 || c.type === 'target') continue;
  const detail = 'building' in c ? c.building : 'tower' in c ? c.tower : 'upgrade' in c ? `${c.group} ${c.index} ${c.upgrade}` : 'track' in c ? c.track : 'stance' in c ? c.stance : 'power' in c ? c.power : c.type === 'demolish' ? `${c.group} ${c.index}` : '';
  console.log(`${clock(tick)} ${c.type} ${detail}`);
}
