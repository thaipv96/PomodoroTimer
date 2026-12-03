import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = await readFile(path.join(root, 'index.html'), 'utf8');

function appSource() {
  const match = html.match(/<script\s+id="pomodoro-app">([\s\S]*?)<\/script>/i);
  assert.ok(match, 'embedded app script must exist');
  return match[1];
}

test('index.html is standalone and its JavaScript parses', () => {
  assert.match(html, /<title>Pomodoro/);
  assert.doesNotMatch(html, /src\/main\.tsx|type=["']module["']|<script[^>]+src=/i);
  assert.doesNotThrow(() => new vm.Script(appSource()));
});

test('timer controls and settings mount points exist', () => {
  for (const id of ['timer-digits','ring-progress','start-button','reset-button','skip-button','settings-button','settings-root','import-file']) {
    assert.match(html, new RegExp(`id=["']${id}["']`), `missing #${id}`);
  }
  for (const mode of ['focus','shortBreak','longBreak']) assert.match(html, new RegExp(`data-mode=["']${mode}["']`));
});

test('backup and offline self-test paths are present', () => {
  const source = appSource();
  assert.match(source, /schemaVersion:1/);
  assert.match(source, /async function importBackup/);
  assert.match(source, /normalizeSession/);
  assert.match(source, /selftest/);
  assert.match(source, /migrateLegacySessions/);
});

test('PWA files and icons are present and manifest is valid JSON', async () => {
  const manifest = JSON.parse(await readFile(path.join(root, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.name, 'Pomodoro — Focus Timer');
  for (const file of ['sw.js','favicon.svg','icons/icon-192.svg','icons/icon-512.svg']) await access(path.join(root,file));
  const swSource = await readFile(path.join(root,'sw.js'),'utf8');
  assert.doesNotThrow(() => new vm.Script(swSource));
});

test('service worker only uses app shell fallback for navigation requests', async () => {
  const sw = await readFile(path.join(root,'sw.js'),'utf8');
  assert.match(sw,/request\.mode\s*===\s*'navigate'/);
  assert.doesNotMatch(sw,/catch\s*\([^)]*\)\s*=>\s*\(?\s*cache\.match\(['"]\.\/index\.html['"]\)/);
});


test('mode selection is wired to real UI clicks and focus view is minimal', () => {
  const source = appSource();
  assert.match(source, /\$\('#mode-selector'\)\.addEventListener\('click'/);
  assert.match(source, /switchMode\(button\.dataset\.mode\)/);
  assert.match(source, /timer\.mode === 'longBreak'[\s\S]*?interval/);
  assert.match(html, /focus-only \.timer-heading/);
  assert.match(html, /focus-only \.timer-controls/);
  assert.match(html, /font-size:14px/);
});


test('service worker cache version is bumped for the fixed app shell', async () => {
  const sw = await readFile(path.join(root, 'sw.js'), 'utf8');
  assert.match(sw, /pomodoro-shell-v4/);
});


test('theme is limited to Light and Dark with Light as the default', () => {
  const source = appSource();
  assert.match(source, /theme: 'light'/);
  assert.match(source, /source\.theme === 'dark' \? 'dark' : 'light'/);
  assert.match(source, /updateSettings\(\{theme:settings\.theme==='light'\?'dark':'light'\}\)/);
  assert.match(html, /--bg:#000; --surface:#050505/);
  assert.doesNotMatch(source, /<option value="system"/);
});

test('ten offline sound presets and separate focus/break selections exist', () => {
  const source = appSource();
  assert.match(source, /const SOUND_PRESETS = \[/);
  assert.match(source, /const SOUND_IDS = SOUND_PRESETS\.map/);
  assert.match(source, /focusStartSound: 'rising-chime'/);
  assert.match(source, /breakStartSound: 'gentle-chime'/);
  assert.match(source, /id="focus-start-sound" data-setting="focusStartSound"/);
  assert.match(source, /id="break-start-sound" data-setting="breakStartSound"/);
  assert.match(source, /data-action="preview-focus-sound"/);
  assert.match(source, /data-action="preview-break-sound"/);
  assert.match(source, /function playSessionStartSound\(mode\)/);
  assert.match(source, /if\(isNewSession\)playSessionStartSound\(timer\.mode\)/);
});

test('screen wake lock can be enabled independently from a running timer', () => {
  const source = appSource();
  assert.match(source, /keepScreenOn: false/);
  assert.match(source, /function needsWakeLock\(\) \{ return timer\.status==='running' \|\| settings\.keepScreenOn; \}/);
  assert.match(source, /navigator\.wakeLock\.request\('screen'\)/);
  assert.match(source, /toggleField\('keepScreenOn'/);
});

test('Google Roboto typography is loaded with local font fallbacks', () => {
  assert.match(html, /fonts\.googleapis\.com\/css2\?family=Roboto/);
  assert.match(html, /--font:"Google Sans",Roboto,"Noto Sans",Arial,sans-serif/);
});
