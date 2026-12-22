/**
 * Game simulator: plays matches without graphics to tune values and check factions.
 *
 *   npm run sim                                     standard balance report
 *   npm run sim -- --a hard --b normal -n 20        one pairing, sides swapped every other match
 *   npm run sim -- --suite mono                     one-building armies against Hard
 *   npm run sim -- --fa kingdom --fb otherfaction   faction against faction
 *   npm run sim -- --override my-values.json        try values without editing the data
 *   npm run sim -- --units                          add a per-unit efficiency table
 *   npm run sim -- --a log:match.json --b hard      a player's build order from a match log
 *   npm run sim -- --suite human                    Hard against the pool in matches/pool.json, as one score
 */
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import type { PlayerKind } from '../src/ai';
import { loadGameData } from '../src/data/node';
import { jobsAgainst, loadOpponents, scoreOf } from './pool';
import { createPool, defaultWorkers, type Job } from './runner';

/** Hard against every opponent of the pool. */
async function human(faction: string, n: number, workers: number, override?: object) {
  const opponents = loadOpponents();
  const pool = createPool(workers);
  const started = Date.now();
  const results = await pool.run(jobsAgainst(opponents, { kind: 'hard' }, faction, n, 100, override));
  pool.close();
  const { rates, total } = scoreOf(opponents, results, n);
  console.log(`\n${'Hard against'.padEnd(24)}wins   weight`);
  opponents.forEach((o, i) => console.log(`${o.name.padEnd(24)}${`${Math.round(rates[i] * 100)}%`.padEnd(7)}${o.weight}`));
  console.log(`\nScore ${(total * 100).toFixed(1)} (${results.length} matches in ${((Date.now() - started) / 1000).toFixed(0)} s)`);
}

async function main() {
  const { values: args } = parseArgs({
    options: {
      a: { type: 'string' },
      b: { type: 'string' },
      fa: { type: 'string' },
      fb: { type: 'string' },
      n: { type: 'string', short: 'n', default: '10' },
      suite: { type: 'string', default: 'levels' },
      override: { type: 'string' },
      units: { type: 'boolean', default: false },
      show: { type: 'boolean', default: false },
      workers: { type: 'string', default: String(defaultWorkers) },
    },
  });
  const data = loadGameData();
  const first = Object.keys(data.factions)[0];
  const override = args.override ? JSON.parse(readFileSync(args.override, 'utf8')) : undefined;
  const fa = args.fa ?? first;
  const fb = args.fb ?? first;

  if (args.suite === 'human' && !args.a) return human(fa, Number(args.n), Number(args.workers), override);

  let pairs: [PlayerKind, PlayerKind][];
  if (args.a) pairs = [[args.a as PlayerKind, (args.b ?? 'hard') as PlayerKind]];
  else if (args.suite === 'mono') pairs = Object.keys(data.factions[fa].spawners).map((id) => [`mono:${id}`, 'hard']);
  else pairs = [['hard', 'normal'], ['normal', 'easy'], ['hard', 'rush'], ['hard', 'turtle'], ['hard', 'greed']];

  const n = Number(args.n);
  const jobs = pairs.flatMap(([a, b]) =>
    Array.from({ length: n }, (_, i): Job => ({ a, b, fa, fb, seed: 100 + i, swapped: i % 2 === 1, override })),
  );
  const started = Date.now();
  const pool = createPool(Number(args.workers));
  const results = await pool.run(jobs);
  pool.close();

  console.log(`\n${'A'.padEnd(18)}${'B'.padEnd(10)}A wins   minutes: median (min-max)`);
  for (const [a, b] of pairs) {
    const rows = results.filter((r) => r.job.a === a && r.job.b === b);
    const times = rows.map((r) => r.minutes).sort((x, y) => x - y);
    const wins = rows.reduce((t, r) => t + r.score, 0) / rows.length;
    console.log(
      `${a.padEnd(18)}${b.padEnd(10)}${`${Math.round(wins * 100)}%`.padEnd(9)}${times[times.length >> 1].toFixed(1)} (${times[0].toFixed(1)}-${times.at(-1)!.toFixed(1)})`,
    );
  }

  if (args.show) for (const r of results) console.log(`\n${r.job.a} (${r.score ? 'won' : 'lost'}): ${r.built[0]}\n${r.job.b}: ${r.built[1]}`);

  if (args.units) {
    console.log('\nUnit                 trained   damage/unit   damage per unit per building cost');
    const faction = data.factions[fa];
    for (const def of Object.values(faction.spawners)) {
      let trained = 0;
      let damage = 0;
      for (const r of results) {
        for (const s of r.stats) {
          trained += s.unitSpawned[def.unit] ?? 0;
          damage += s.unitDamage[def.unit] ?? 0;
        }
      }
      const each = trained ? damage / trained : 0;
      console.log(
        `${faction.units[def.unit].name.padEnd(20)} ${String(trained).padStart(7)}   ${each.toFixed(0).padStart(11)}   ${(each / (def.gold + 2 * def.crystals)).toFixed(2)}`,
      );
    }
  }
  console.log(`\n${jobs.length} matches in ${((Date.now() - started) / 1000).toFixed(0)} s`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
