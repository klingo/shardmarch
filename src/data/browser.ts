import { buildGameData, type RawData } from './build';
import ai from './ai.json';
import invasion from './invasion.json';
import matchups from './matchups.json';
import rules from './rules.json';

// Every folder under factions/ is picked up automatically.
const files = import.meta.glob('./factions/*/*.json', { eager: true, import: 'default' });

export function loadGameData() {
  const raw: RawData = { rules, matchups, ai, invasion, factions: {} };
  for (const [path, json] of Object.entries(files)) {
    const [, folder, name] = path.match(/factions\/([^/]+)\/([^/]+)\.json$/)!;
    (raw.factions[folder] ??= {})[name] = json;
  }
  return buildGameData(raw);
}
