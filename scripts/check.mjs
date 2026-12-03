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
const appSource = appScriptMatches[0][1];
if (!appSource.includes('const SOUND_PRESETS = [') || !appSource.includes('function playSessionStartSound(mode)')) throw new Error('Session-start sound selection is missing.');
if (!appSource.includes('keepScreenOn: false') || !appSource.includes("navigator.wakeLock.request('screen')")) throw new Error('Screen Wake Lock support is missing.');
if (/option value=\"system\"/.test(html)) throw new Error('System theme option must be removed.');
if (!appSource.includes('id=\"focus-start-sound\"') || !appSource.includes('id=\"break-start-sound\"')) throw new Error('The separate focus and break sound settings are missing.');
console.log(`Source check passed: embedded JavaScript parses, ${requiredIds.length} required UI elements exist, sound presets and Wake Lock are present, local assets and manifest are valid.`);
