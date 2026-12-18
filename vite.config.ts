import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

function commit(): string {
  try {
    return execSync('git rev-parse --short=7 HEAD').toString().trim();
  } catch {
    return 'unknown';
  }
}

export default defineConfig({
  base: './',
  worker: { format: 'es' },
  define: { __BUILD__: JSON.stringify(`v${version} · ${new Date().toISOString().slice(0, 10)} · ${commit()}`) },
});
