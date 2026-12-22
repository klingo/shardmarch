/** Plays simulated matches on all processor threads. Run as a worker, it plays the jobs it is sent. */
import { fork } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { availableParallelism, constants, setPriority } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createBrain, type PlayerKind, runMatch } from '../src/ai';
import { planBrain, planFrom } from '../src/ai/plan';
import { strategistBrain } from '../src/ai/strategist';
import type { GameData, StrategistParams } from '../src/data/types';
import { loadGameData } from '../src/data/node';
import type { MatchLog } from '../src/replay';
import { createGame } from '../src/sim/create';
import type { SideState, SideStats } from '../src/sim/types';

export interface Job {
  a: PlayerKind;
  b: PlayerKind;
  /** A computer player with these settings instead of the kind named. */
  paramsA?: StrategistParams;
  paramsB?: StrategistParams;
  fa: string;
  fb: string;
  seed: number;
  swapped: boolean;
  override?: object;
}

export interface Result {
  job: Job;
  /** 1 when player A won, 0 when B won, 0.5 for a draw. */
  score: number;
  minutes: number;
  stats: [SideStats, SideStats];
  /** Buildings at minute 6 (or the end), for A and B. */
  built: [string, string];
}

/** All threads but two, so the computer stays usable. */
export const defaultWorkers = Math.max(1, availableParallelism() - 2);

function describe(side: SideState) {
  const counts: Record<string, number> = {};
  for (const b of side.plots) if (b) counts[b.type] = (counts[b.type] ?? 0) + 1;
  const towers = side.towers.filter(Boolean).length;
  const mines = side.mines.filter(Boolean).length;
  return `${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')} | towers ${towers}, mines ${mines}, gold ${side.gold.toFixed(0)}`;
}

function brain(data: GameData, kind: PlayerKind, params: StrategistParams | undefined, seed: number) {
  if (!kind.startsWith('log:')) return params ? strategistBrain(params, seed) : createBrain(data, kind, seed);
  const log = JSON.parse(readFileSync(kind.slice(4), 'utf8')) as MatchLog;
  return planBrain(params ?? data.ai.hard, planFrom(log.commands, 0, data.rules.tickRate));
}

function play(job: Job): Result {
  const data = loadGameData(job.override);
  const factions: [string, string] = job.swapped ? [job.fb, job.fa] : [job.fa, job.fb];
  const game = createGame(data, { seed: job.seed, factions, difficulty: job.a === 'easy' || job.b === 'easy' ? 'easy' : undefined });
  const a = brain(data, job.a, job.paramsA, job.seed * 7 + 1);
  const b = brain(data, job.b, job.paramsB, job.seed * 13 + 5);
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

/** Worker processes that stay up, for programs that run many batches. */
export function createPool(workers = defaultWorkers) {
  const children = Array.from({ length: workers }, () => fork(fileURLToPath(import.meta.url), [], { env: { ...process.env, SIM_WORKER: '1' } }));
  return {
    /** Results are in the order of the jobs. */
    run(jobs: Job[]): Promise<Result[]> {
      const results: Result[] = new Array(jobs.length);
      let next = 0;
      let left = jobs.length;
      return new Promise((done, fail) => {
        if (!left) done(results);
        for (const child of children) {
          let current = -1;
          const send = () => {
            if (next < jobs.length) {
              current = next++;
              child.send(jobs[current]);
            }
          };
          child.removeAllListeners();
          child.on('message', (r) => {
            results[current] = r as Result;
            if (--left === 0) done(results);
            else send();
          });
          child.on('error', fail);
          child.on('exit', (code) => fail(new Error(`worker exited with ${code}`)));
          send();
        }
      });
    },
    close() {
      for (const child of children) {
        child.removeAllListeners();
        child.kill();
      }
    },
  };
}

if (process.env.SIM_WORKER) {
  // At normal priority Windows keeps background processes on the efficiency cores of hybrid processors.
  if (process.platform === 'win32') setPriority(constants.priority.PRIORITY_ABOVE_NORMAL);
  process.on('message', (job: Job) => process.send!(play(job)));
}
