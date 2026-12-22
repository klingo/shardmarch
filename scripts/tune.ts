/**
 * Tries settings for the computer opponent against the pool of matches/pool.json.
 *
 *   npm run tune -- --try variants.json [-n 40] [--only old,flyers]
 *
 * The file maps a name to settings laid over Hard's: {"mercs": {"mercsFirst": 1}}. Hard as it is now is always
 * measured too. Seeds are the same for every variant, so that differences are not only luck.
 *
 *   npm run tune -- --search <name> [--only old,flyers] [-n 8] [--population 16] [--generations 8]
 *
 * (with --from, starting at an earlier result) searches for better settings against those opponents and writes the best to sim-results/search-<name>.json.
 */
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import type { StrategistParams } from '../src/data/types';
import { loadGameData } from '../src/data/node';
import { jobsAgainst, loadOpponents, scoreOf } from './pool';
import { createPool } from './runner';
import { search } from './search';

async function main() {
  const { values: args } = parseArgs({
    options: {
      try: { type: 'string' },
      n: { type: 'string', short: 'n', default: '40' },
      only: { type: 'string' },
      seed: { type: 'string', default: '100' },
      search: { type: 'string' },
      population: { type: 'string', default: '16' },
      generations: { type: 'string', default: '8' },
      // Start from the result of an earlier search.
      from: { type: 'string' },
    },
  });
  const data = loadGameData();
  const faction = Object.keys(data.factions)[0];
  const only = args.only?.split(',');
  const opponents = loadOpponents().filter((o) => !only || only.some((part) => o.name.includes(part)));
  const variants: Record<string, Partial<StrategistParams>> = { now: {}, ...(args.try ? JSON.parse(readFileSync(args.try, 'utf8')) : {}) };
  const n = Number(args.n);
  const pool = createPool();
  if (args.search) {
    await search(data, pool, opponents, { name: args.search, population: Number(args.population), generations: Number(args.generations), n, from: args.from ? JSON.parse(readFileSync(args.from, 'utf8')).params : undefined });
    pool.close();
    return;
  }
  console.log(`${'variant'.padEnd(20)}score  ${opponents.map((o) => o.name.replace('build 2026-', '').slice(0, 9).padStart(10)).join('')}`);
  for (const [name, patch] of Object.entries(variants)) {
    const params = { ...data.ai.hard, ...patch };
    const results = await pool.run(jobsAgainst(opponents, { kind: 'hard', params }, faction, n, Number(args.seed)));
    const { rates, total } = scoreOf(opponents, results, n);
    console.log(`${name.padEnd(20)}${(total * 100).toFixed(1).padEnd(7)}${rates.map((r) => `${Math.round(r * 100)}%`.padStart(10)).join('')}`);
  }
  pool.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
