/**
 * Evolutionary search for settings of the computer opponent: the best of each generation survive and are
 * measured again, the rest of the next one are mutated mixtures of them.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { GameData, StrategistParams } from '../src/data/types';
import { jobsAgainst, type Opponent, scoreOf } from './pool';
import type { createPool } from './runner';

/** Settings that are searched, with their range. Whole numbers where marked. */
const GENES: [name: keyof StrategistParams, min: number, max: number, whole?: boolean][] = [
  ['counterWeight', 0, 2], ['diversity', 0, 1.2], ['noise', 0, 0.2], ['upgradeBias', 0.4, 2.5],
  ['mineEvery', 15, 150, true], ['maxMines', 2, 4, true], ['lodgeAt', 90, 420, true], ['maxLodges', 1, 2, true],
  ['towerAt', 60, 600, true], ['towers', 0, 4, true], ['meteorMin', 2, 10, true],
  ['holdBelow', 0.2, 1, false], ['saveShare', 0, 0.5], ['elite', 0, 2, true],
];

/** Rules that are either off or on, with the value they have when on. */
const SWITCHES: [name: keyof StrategistParams, on: number][] = [
  ['mercsFirst', 1], ['releaseFund', 1], ['safeLodges', 1], ['spare', 1], ['hoard', 60], ['muster', 1.1], ['blockers', 3], ['surgeRide', 15],
];

type Genome = Record<string, number>;

export async function search(
  data: GameData,
  pool: ReturnType<typeof createPool>,
  opponents: Opponent[],
  options: { name: string; population: number; generations: number; n: number; from?: StrategistParams },
) {
  const from = options.from ?? data.ai.hard;
  const faction = Object.keys(data.factions)[0];
  const buildings = Object.keys(data.factions[faction].spawners);
  let state = [...options.name].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) >>> 0;
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const normal = () => Math.sqrt(-2 * Math.log(random() || 1e-9)) * Math.cos(2 * Math.PI * random());
  const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

  // Building weights are searched as powers of two, so that halving is as likely as doubling.
  const start: Genome = {};
  for (const [name] of GENES) start[name] = from[name] as number;
  for (const [name] of SWITCHES) start[name] = (from[name] as number | undefined) ?? 0;
  for (const b of buildings) start[`w:${b}`] = Math.log2(from.weights?.[b] ?? 1);

  const mutate = (g: Genome, strength: number): Genome => {
    const next = { ...g };
    for (const [name, min, max, whole] of GENES) {
      if (random() > 0.3) continue;
      const v = clamp(next[name] + normal() * (max - min) * strength, min, max);
      next[name] = whole ? Math.round(v) : Math.round(v * 100) / 100;
    }
    for (const [name, on] of SWITCHES) if (random() < strength / 2) next[name] = next[name] ? 0 : on;
    for (const b of buildings) {
      if (random() < 0.35) next[`w:${b}`] = Math.round(clamp(next[`w:${b}`] + normal() * 6 * strength, -3, 2) * 100) / 100;
    }
    return next;
  };
  const paramsOf = (g: Genome): StrategistParams => ({
    ...data.ai.hard,
    ...Object.fromEntries([...GENES, ...SWITCHES].map(([name]) => [name, g[name]])),
    weights: Object.fromEntries(buildings.map((b) => [b, Math.round(2 ** g[`w:${b}`] * 100) / 100])),
  });

  interface Member { genome: Genome; total: number; games: number }
  const member = (genome: Genome): Member => ({ genome, total: 0, games: 0 });
  let members = [member(start), ...Array.from({ length: options.population - 1 }, () => member(mutate(start, 0.35)))];
  mkdirSync('sim-results', { recursive: true });
  const file = `sim-results/search-${options.name}.json`;
  const keep = Math.max(2, Math.round(options.population / 4));

  for (let generation = 0; generation < options.generations; generation++) {
    // New seeds every time: what only won by luck is found out.
    const seed = 1000 + generation * options.n;
    const jobs = members.flatMap((m) => jobsAgainst(opponents, { kind: 'hard', params: paramsOf(m.genome) }, faction, options.n, seed));
    const results = await pool.run(jobs);
    const each = opponents.length * options.n;
    members.forEach((m, i) => {
      const { total } = scoreOf(opponents, results.slice(i * each, (i + 1) * each), options.n);
      m.total += total;
      m.games++;
    });
    const value = (m: Member) => m.total / m.games;
    // Those measured once are trusted a little less than those that have held up.
    members.sort((a, b) => value(b) - 0.04 / b.games - (value(a) - 0.04 / a.games));
    const best = members[0];
    console.log(`${options.name} generation ${generation + 1}/${options.generations}: best ${(value(best) * 100).toFixed(1)} over ${best.games}`);
    writeFileSync(file, JSON.stringify({ score: value(best), generations: best.games, params: paramsOf(best.genome) }, null, 2));
    const parents = members.slice(0, keep);
    const pick = () => parents[Math.floor(random() * parents.length)].genome;
    members = [
      ...parents,
      ...Array.from({ length: options.population - keep }, () => {
        const [a, b] = [pick(), pick()];
        const mixed = Object.fromEntries(Object.keys(a).map((k) => [k, random() < 0.5 ? a[k] : b[k]]));
        return member(mutate(mixed, 0.2));
      }),
    ];
  }
}
