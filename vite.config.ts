import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

function git(args: string): string {
  try {
    return execSync(`git ${args}`).toString().trim();
  } catch {
    return 'unknown';
  }
}

// Major and minor are set by hand in package.json; the last number counts commits, so it rises by itself.
const [major, minor] = version.split('.');
const build = `v${major}.${minor}.${git('rev-list --count HEAD')}`;

export default defineConfig({
  base: './',
  worker: { format: 'es' },
  define: { __BUILD__: JSON.stringify(`${build} · ${new Date().toISOString().slice(0, 10)} · ${git('rev-parse --short=7 HEAD')}`) },
});
