import { readFile, access } from 'node:fs/promises';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = await readFile(path.join(root, 'index.html'), 'utf8');
const appScriptMatches = [...html.matchAll(/<script\s+id="pomodoro-app">([\s\S]*?)<\/script>/gi)];
if (appScriptMatches.length !== 1) throw new Error(`Expected one embedded app script, found ${appScriptMatches.length}.`);
new vm.Script(appScriptMatches[0][1], { filename: 'pomodoro-app.js' });

const requiredIds = [
  'app', 'topbar', 'timer-digits', 'timer-label', 'ring-progress', 'start-button',
  'reset-button', 'skip-button', 'theme-button', 'settings-button', 'settings-root',
  'import-file', 'history-content', 'completed-today', 'focus-today'
];
for (const id of requiredIds) {
  if (!new RegExp(`id=["']${id}["']`).test(html)) throw new Error(`Missing required HTML element #${id}.`);
}
if (/src\/main\.tsx|type=["']module["']|<script[^>]+src=/i.test(html)) {
  throw new Error('Standalone page must not depend on a bundler, module loader, or external script.');
}

const assets = ['favicon.svg', 'manifest.webmanifest', 'sw.js', 'icons/icon-192.svg', 'icons/icon-512.svg'];
for (const asset of assets) await access(path.join(root, asset));
JSON.parse(await readFile(path.join(root, 'manifest.webmanifest'), 'utf8'));
new vm.Script(await readFile(path.join(root, 'sw.js'), 'utf8'), { filename: 'sw.js' });
console.log(`Source check passed: embedded JavaScript parses, ${requiredIds.length} required UI elements exist, local assets and manifest are valid.`);
