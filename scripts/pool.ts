/**
 * The opponents Hard is measured against (matches/pool.json): recorded build orders, Hard as it was before this
 * work, Normal, the scripts and computer players that keep to one kind of army.
 */
import { readFileSync } from 'node:fs';
import type { PlayerKind } from '../src/ai';
import type { StrategistParams } from '../src/data/types';
import type { Job, Result } from './runner';

export interface Opponent {
  name: string;
  /** How much it counts towards the one score. */
  weight: number;
  kind: PlayerKind;
  params?: StrategistParams;
}

interface PoolFile {
  /** Hard's settings as they were, which the computer players below start from. */
  base: StrategistParams;
  opponents: { name: string; weight: number; kind?: PlayerKind; params?: Partial<StrategistParams> }[];
}

export function loadOpponents(): Opponent[] {
  const file = JSON.parse(readFileSync('matches/pool.json', 'utf8')) as PoolFile;
  return file.opponents.map((o) => ({
    name: o.name,
    weight: o.weight,
    kind: o.kind ?? 'hard',
    // Build orders decide their powers and stance with these settings too, so that they do not change with Hard.
    params: o.kind && !o.kind.startsWith('log:') ? undefined : { ...file.base, ...o.params },
  }));
}

/** Matches of one player, with sides swapped every other match, against each opponent. */
export const jobsAgainst = (opponents: Opponent[], a: { kind: PlayerKind; params?: StrategistParams }, faction: string, n: number, seed = 100, override?: object): Job[] =>
  opponents.flatMap((o) =>
    Array.from({ length: n }, (_, i): Job => ({
      a: a.kind, paramsA: a.params, b: o.kind, paramsB: o.params, fa: faction, fb: faction, seed: seed + i, swapped: i % 2 === 1, override,
    })),
  );

/** Win rate against each opponent, from results in the order of `jobsAgainst`, and their weighted average. */
export function scoreOf(opponents: Opponent[], results: Result[], n: number) {
  const rates = opponents.map((_, i) => results.slice(i * n, (i + 1) * n).reduce((t, r) => t + r.score, 0) / n);
  const weight = opponents.reduce((t, o) => t + o.weight, 0);
  return { rates, total: opponents.reduce((t, o, i) => t + o.weight * rates[i], 0) / weight };
}
