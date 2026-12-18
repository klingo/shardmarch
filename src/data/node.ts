import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildGameData, type RawData } from './build';

const root = new URL('./', import.meta.url);
const read = (path: string) => JSON.parse(readFileSync(fileURLToPath(new URL(path, root)), 'utf8'));

/** Deep-merges an override object into the raw data (used by the simulator). */
function merge(target: any, patch: any) {
  for (const [k, v] of Object.entries(patch)) {
    // These keys would change the prototype of every object.
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    if (v && typeof v === 'object' && !Array.isArray(v) && typeof target[k] === 'object') merge(target[k], v);
    else target[k] = v;
  }
}

export function loadRawData(): RawData {
  const raw: RawData = { rules: read('rules.json'), matchups: read('matchups.json'), ai: read('ai.json'), invasion: read('invasion.json'), factions: {} };
  for (const dir of readdirSync(fileURLToPath(new URL('factions/', root)), { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const files: Record<string, unknown> = {};
    for (const file of readdirSync(fileURLToPath(new URL(`factions/${dir.name}/`, root)))) {
      if (file.endsWith('.json')) files[file.slice(0, -5)] = read(`factions/${dir.name}/${file}`);
    }
    raw.factions[dir.name] = files;
  }
  return raw;
}

export function loadGameData(override?: object) {
  const raw = loadRawData();
  if (override) merge(raw, override);
  return buildGameData(raw);
}
