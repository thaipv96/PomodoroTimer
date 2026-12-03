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
  assert.match(sw, /pomodoro-shell-v6/);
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

test('minimal interface removes helper annotations and orders controls left to right', () => {
  const controls = html.match(/<div class="timer-controls">([\s\S]*?)<\/div>/)?.[1] ?? '';
  const order = ['reset-button', 'start-button', 'skip-button'].map((id) => controls.indexOf(`id="${id}"`));
  assert.ok(order.every((position) => position >= 0), 'all three timer controls must exist');
  assert.ok(order[0] < order[1] && order[1] < order[2], 'expected Reset → Start/Pause/Resume → Skip');
  for (const removed of ['status-label', 'keyboard-hint', 'privacy-note', 'app-footer', 'setting-hint', 'about-footer']) {
    assert.doesNotMatch(html, new RegExp(removed), `${removed} should not be rendered`);
  }
  assert.match(html, /id="timer-label"/);
  assert.match(html, /id="session-count"/);
  assert.match(html, /id="focus-button"/);
});


test('elapsed sessions are completed before reset, skip, or explicit mode changes', () => {
  const source = appSource();
  assert.match(source, /function finalizeExpiredSession\(options = \{\}\)/);
  assert.match(source, /if \(finalizeExpiredSession\(\)\) return;/);
  assert.match(source, /finalizeExpiredSession\(\{autoStartNext:false\}\)/);
  assert.match(source, /options\.autoStartNext!==false/);
});

test('page restored from back-forward cache revives timer and Wake Lock lifecycle', () => {
  const source = appSource();
  assert.match(source, /window\.addEventListener\('pageshow',\(\)=>\{destroyed=false;tick\(\);if\(needsWakeLock\(\)\)void requestWakeLock\(\);\}\)/);
});

test('Escape closes settings even when an input has focus; modal Tab navigation is trapped', () => {
  const source = appSource();
  assert.match(source, /if \(key==='escape' && settingsOpen\)/);
  assert.match(source, /if \(settingsOpen && key==='tab'\)/);
  assert.match(source, /const focusable=\$\$\('button:not\(\[disabled\]\),input:not\(\[disabled\]\),select:not\(\[disabled\]\)/);
});

test('Space key leaves native keyboard activation to focused buttons', () => {
  const source = appSource();
  assert.match(source, /target\.closest\('button,a,\[role="button"\]'\)/);
  assert.match(source, /if \(key===' ' && isNativeButtonTarget\) return/);
});

test('timer snapshots reject impossible completed live state and cycle counters are integers', () => {
  const source = appSource();
  assert.match(source, /!\['idle','running','paused'\]\.includes\(candidate\.status\)/);
  assert.match(source, /completedFocusCount:Math\.floor\(clamp\(candidate\.completedFocusCount/);
});

test('backup session validator rejects non-numeric and impossible durations', () => {
  const source = appSource();
  assert.match(source, /typeof value === 'number' && Number\.isFinite\(value\)/);
  assert.match(source, /actualDuration > plannedDuration \+ 1000/);
});

test('package metadata and lockfile agree on 1.4.0', async () => {
  const pkg = JSON.parse(await readFile(path.join(root,'package.json'),'utf8'));
  const lock = JSON.parse(await readFile(path.join(root,'package-lock.json'),'utf8'));
  assert.equal(pkg.version,'1.4.0');
  assert.equal(lock.version,'1.4.0');
  assert.equal(lock.packages[''].version,'1.4.0');
});
