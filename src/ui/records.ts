import achievements from '../data/achievements.json';
import type { Difficulty } from '../ai';
import type { Game } from '../sim/types';

export const ACHIEVEMENTS = achievements;

export interface MatchRecord {
  date: string;
  difficulty: Difficulty;
  result: 'win' | 'loss' | 'draw';
  seconds: number;
  kills: number;
}

export interface Saved {
  unlocked: string[];
  fastest: Partial<Record<Difficulty, number>>;
  history: MatchRecord[];
  sound: boolean;
  music: boolean;
  /** Minutes until the monsters arrive. */
  invasionMinutes: number;
}

const KEY = 'shardmarch';
const empty = (): Saved => ({ unlocked: [], fastest: {}, history: [], sound: true, music: true, invasionMinutes: 10 });

export function load(): Saved {
  try {
    return { ...empty(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return empty();
  }
}

export function save(saved: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // Storage can be unavailable (private windows); the game still works.
  }
}

/** Achievements the player (left side) has earned in the match so far. */
export function earned(game: Game, difficulty: Difficulty): string[] {
  const s = game.sides[0];
  const won = game.winner === 0;
  const got: [string, boolean][] = [
    ['firstWin', won],
    ['winNormal', won && difficulty === 'normal'],
    ['winHard', won && difficulty === 'hard'],
    ['swift', won && difficulty !== 'easy' && game.time < 9 * 60],
    ['veteran', s.stats.maxLevel >= 3],
    ['meteor', s.stats.bestMeteor >= 25],
    ['slayer', s.stats.kills >= 500],
    ['untouched', won && s.stats.keepDamage === 0],
    ['monoWin', won && s.stats.spawnerTypes.length === 1],
    ['hoarder', s.stats.crystalsEarned >= 6000],
  ];
  return got.filter(([, yes]) => yes).map(([id]) => id);
}

/** Stores new achievements and returns those unlocked just now. */
export function unlock(saved: Saved, ids: string[]): string[] {
  const fresh = ids.filter((id) => !saved.unlocked.includes(id));
  if (fresh.length) {
    saved.unlocked.push(...fresh);
    save(saved);
  }
  return fresh;
}

export function recordMatch(saved: Saved, game: Game, difficulty: Difficulty) {
  const result = game.winner === 0 ? 'win' : game.winner === 1 ? 'loss' : 'draw';
  saved.history = [
    { date: new Date().toISOString().slice(0, 10), difficulty, result, seconds: Math.round(game.time), kills: game.sides[0].stats.kills } as MatchRecord,
    ...saved.history,
  ].slice(0, 20);
  if (result === 'win' && !(saved.fastest[difficulty]! <= game.time)) saved.fastest[difficulty] = Math.round(game.time);
  save(saved);
}

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
