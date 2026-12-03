import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = await readFile(path.join(root, 'sw.js'), 'utf8');

function createHarness({ fetchImpl = async () => new FakeResponse('network'), initialCaches = [] } = {}) {
  const listeners = new Map();
  const entries = new Map();
  const cacheNames = new Set(initialCaches);
  const cacheOperations = { added: [], put: [], deleted: [], skipped: 0, claimed: 0 };
  class FakeResponse {
    constructor(body, ok = true) { this.body = body; this.ok = ok; }
    clone() { return new FakeResponse(this.body, this.ok); }
    static error() { return new FakeResponse('NETWORK_ERROR', false); }
  }
  const cache = {
    async addAll(items) {
      cacheOperations.added.push(...items);
      for (const item of items) entries.set(new URL(item, 'https://pomodoro.test/').href, new FakeResponse(`cached:${item}`));
    },
    async put(request, response) {
      const key = typeof request === 'string' ? new URL(request, 'https://pomodoro.test/').href : request.url;
      entries.set(key, response);
      cacheOperations.put.push(key);
    },
    async match(request) {
      const key = typeof request === 'string' ? new URL(request, 'https://pomodoro.test/').href : request.url;
      return entries.get(key) || null;
    }
  };
  const caches = {
    async open(name) { cacheNames.add(name); return cache; },
    async keys() { return [...cacheNames]; },
    async delete(name) { cacheOperations.deleted.push(name); return cacheNames.delete(name); },
    async match(request) { return cache.match(request); }
  };
  const self = {
    location: { origin: 'https://pomodoro.test' },
    clients: { async claim() { cacheOperations.claimed += 1; } },
    async skipWaiting() { cacheOperations.skipped += 1; },
    addEventListener(type, callback) { listeners.set(type, callback); }
  };
  vm.runInNewContext(source, { self, caches, fetch: fetchImpl, URL, Response: FakeResponse, Promise });
  return { listeners, caches, cache, cacheNames, cacheOperations, FakeResponse };
}

test('service worker install precaches all app-shell files and skips waiting', async () => {
  const harness = createHarness();
  let pending;
  harness.listeners.get('install')({ waitUntil(value) { pending = value; } });
  await pending;
  assert.ok(harness.cacheNames.has('pomodoro-shell-v6'));
  assert.ok(harness.cacheOperations.added.includes('./index.html'));
  assert.ok(harness.cacheOperations.added.includes('./manifest.webmanifest'));
  assert.ok(harness.cacheOperations.added.includes('./icons/icon-192.svg'));
  assert.equal(harness.cacheOperations.skipped, 1);
});

test('service worker activation prunes only old Pomodoro caches and claims clients', async () => {
  const harness = createHarness({ initialCaches: ['pomodoro-shell-v5', 'pomodoro-old', 'other-cache', 'pomodoro-shell-v6'] });
  let pending;
  harness.listeners.get('activate')({ waitUntil(value) { pending = value; } });
  await pending;
  assert.deepEqual(harness.cacheOperations.deleted.sort(), ['pomodoro-old', 'pomodoro-shell-v5'].sort());
  assert.equal(harness.cacheOperations.claimed, 1);
  assert.ok(harness.cacheNames.has('other-cache'));
  assert.ok(harness.cacheNames.has('pomodoro-shell-v6'));
});

test('failed navigation falls back to the cached app shell', async () => {
  const harness = createHarness({ fetchImpl: async () => { throw new Error('offline'); } });
  const cached = new harness.FakeResponse('<html>cached shell</html>');
  await harness.cache.put('./index.html', cached);
  const request = { method: 'GET', mode: 'navigate', url: 'https://pomodoro.test/deep-link' };
  let responsePromise;
  harness.listeners.get('fetch')({ request, respondWith(value) { responsePromise = value; } });
  const response = await responsePromise;
  assert.equal(response.body, '<html>cached shell</html>');
});

test('failed script or asset request never receives cached HTML as a fallback', async () => {
  const harness = createHarness({ fetchImpl: async () => { throw new Error('offline'); } });
  await harness.cache.put('./index.html', new harness.FakeResponse('<html>cached shell</html>'));
  const request = { method: 'GET', mode: 'no-cors', url: 'https://pomodoro.test/app.js' };
  let responsePromise;
  harness.listeners.get('fetch')({ request, respondWith(value) { responsePromise = value; } });
  await assert.rejects(responsePromise, /offline/);
});

test('cross-origin and non-GET requests bypass service-worker interception', () => {
  const harness = createHarness();
  for (const request of [
    { method: 'GET', mode: 'cors', url: 'https://fonts.googleapis.com/css2?family=Roboto' },
    { method: 'POST', mode: 'same-origin', url: 'https://pomodoro.test/api' }
  ]) {
    let intercepted = false;
    harness.listeners.get('fetch')({ request, respondWith() { intercepted = true; } });
    assert.equal(intercepted, false);
  }
});
