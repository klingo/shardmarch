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
 */
import { fork } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { availableParallelism, constants, setPriority } from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createBrain, type PlayerKind, runMatch } from '../src/ai';
import { planBrain, planFrom } from '../src/ai/plan';
import type { GameData } from '../src/data/types';
import type { MatchLog } from '../src/replay';
import { loadGameData } from '../src/data/node';
import { createGame } from '../src/sim/create';
import type { SideState, SideStats } from '../src/sim/types';

interface Job {
  a: PlayerKind;
  b: PlayerKind;
  fa: string;
  fb: string;
  seed: number;
  swapped: boolean;
  override?: object;
}

interface Result {
  job: Job;
  /** 1 when player A won, 0 when B won, 0.5 for a draw. */
  score: number;
  minutes: number;
  stats: [SideStats, SideStats];
  /** Buildings at minute 6 (or the end), for A and B. */
  built: [string, string];
}

function describe(side: SideState) {
  const counts: Record<string, number> = {};
  for (const b of side.plots) if (b) counts[b.type] = (counts[b.type] ?? 0) + 1;
  const towers = side.towers.filter(Boolean).length;
  const mines = side.mines.filter(Boolean).length;
  return `${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')} | towers ${towers}, mines ${mines}, gold ${side.gold.toFixed(0)}`;
}

function brain(data: GameData, kind: PlayerKind, seed: number) {
  if (!kind.startsWith('log:')) return createBrain(data, kind, seed);
  const log = JSON.parse(readFileSync(kind.slice(4), 'utf8')) as MatchLog;
  return planBrain(data.ai.hard, planFrom(log.commands, 0, data.rules.tickRate));
}

function play(job: Job): Result {
  const data = loadGameData(job.override);
  const factions: [string, string] = job.swapped ? [job.fb, job.fa] : [job.fa, job.fb];
  const game = createGame(data, { seed: job.seed, factions, difficulty: job.a === 'easy' || job.b === 'easy' ? 'easy' : undefined });
  const a = brain(data, job.a, job.seed * 7 + 1);
  const b = brain(data, job.b, job.seed * 13 + 5);
  let early: [string, string] | undefined;
  runMatch(data, game, job.swapped ? [b, a] : [a, b], (g) => {
    if (g.tick === 6 * 60 * data.rules.tickRate) early = [describe(g.sides[job.swapped ? 1 : 0]), describe(g.sides[job.swapped ? 0 : 1])];
  });
  const mine = job.swapped ? 1 : 0;
  return {
    job,
    score: game.winner === 'draw' ? 0.5 : game.winner === mine ? 1 : 0,
    minutes: game.time / 60,
    stats: [game.sides[mine].stats, game.sides[1 - mine].stats],
    built: early ?? [describe(game.sides[mine]), describe(game.sides[1 - mine])],
  };
}

async function runAll(jobs: Job[], workers: number): Promise<Result[]> {
  const results: Result[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(workers, jobs.length) }, () => {
      const child = fork(fileURLToPath(import.meta.url), [], { env: { ...process.env, SIM_WORKER: '1' } });
      return new Promise<void>((done, fail) => {
        const send = () => {
          if (next < jobs.length) child.send(jobs[next++]);
          else {
            done();
            child.kill();
          }
        };
        child.on('message', (r) => {
          results.push(r as Result);
          send();
        });
        child.on('error', fail);
        child.on('exit', (code) => code && fail(new Error(`worker exited with ${code}`)));
        send();
      });
    }),
  );
  return results;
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
      // All threads but two, so the computer stays usable.
      workers: { type: 'string', default: String(Math.max(1, availableParallelism() - 2)) },
    },
  });
  const data = loadGameData();
  const first = Object.keys(data.factions)[0];
  const override = args.override ? JSON.parse(readFileSync(args.override, 'utf8')) : undefined;
  const fa = args.fa ?? first;
  const fb = args.fb ?? first;

  let pairs: [PlayerKind, PlayerKind][];
  if (args.a) pairs = [[args.a as PlayerKind, (args.b ?? 'hard') as PlayerKind]];
  else if (args.suite === 'mono') pairs = Object.keys(data.factions[fa].spawners).map((id) => [`mono:${id}`, 'hard']);
  else pairs = [['hard', 'normal'], ['normal', 'easy'], ['hard', 'rush'], ['hard', 'turtle'], ['hard', 'greed']];

  const n = Number(args.n);
  const jobs = pairs.flatMap(([a, b]) =>
    Array.from({ length: n }, (_, i): Job => ({ a, b, fa, fb, seed: 100 + i, swapped: i % 2 === 1, override })),
  );
  const started = Date.now();
  const results = await runAll(jobs, Number(args.workers));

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

if (process.env.SIM_WORKER) {
  // At normal priority Windows keeps background processes on the efficiency cores of hybrid processors.
  if (process.platform === 'win32') setPriority(constants.priority.PRIORITY_ABOVE_NORMAL);
  process.on('message', (job: Job) => process.send!(play(job)));
} else {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
