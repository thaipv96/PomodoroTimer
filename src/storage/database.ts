import type { PomodoroSession, Preset, Settings, TimerSnapshot } from '../types';
import { DEFAULT_SETTINGS, DEFAULT_TIMER } from '../core/defaults';

const DB_NAME = 'pomodoro-local';
const DB_VERSION = 1;
const SETTINGS_KEY = 'pomodoro-settings-v1';
const TIMER_KEY = 'pomodoro-timer-v1';

interface BackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  settings: Settings;
  timer: TimerSnapshot;
  sessions: PomodoroSession[];
  presets: Preset[];
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB is not available in this browser.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('sessions')) {
        const store = db.createObjectStore('sessions', { keyPath: 'id' });
        store.createIndex('startTime', 'startTime');
      }
      if (!db.objectStoreNames.contains('presets')) db.createObjectStore('presets', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Cannot open local database.'));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Database request failed.'));
  });
}

export function loadSettings(): Settings {
  try {
    const value = localStorage.getItem(SETTINGS_KEY);
    return value ? { ...DEFAULT_SETTINGS, ...JSON.parse(value) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: Settings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadTimer(): TimerSnapshot {
  try {
    const value = localStorage.getItem(TIMER_KEY);
    return value ? { ...DEFAULT_TIMER, ...JSON.parse(value) } : DEFAULT_TIMER;
  } catch {
    return DEFAULT_TIMER;
  }
}

export function saveTimer(timer: TimerSnapshot): void {
  localStorage.setItem(TIMER_KEY, JSON.stringify(timer));
}

export async function listSessions(): Promise<PomodoroSession[]> {
  const db = await openDatabase();
  const tx = db.transaction('sessions', 'readonly');
  const values = await requestResult(tx.objectStore('sessions').getAll()) as PomodoroSession[];
  db.close();
  return values.sort((a, b) => b.startTime - a.startTime);
}

export async function saveSession(session: PomodoroSession): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('sessions', 'readwrite');
  tx.objectStore('sessions').put(session);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Cannot save session.'));
    tx.onabort = () => reject(tx.error ?? new Error('Session save aborted.'));
  });
  db.close();
}

export async function savePreset(preset: Preset): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('presets', 'readwrite');
  tx.objectStore('presets').put(preset);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Cannot save preset.'));
  });
  db.close();
}

export async function listPresets(): Promise<Preset[]> {
  const db = await openDatabase();
  const tx = db.transaction('presets', 'readonly');
  const values = await requestResult(tx.objectStore('presets').getAll()) as Preset[];
  db.close();
  return values;
}

export async function deletePreset(id: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('presets', 'readwrite');
  tx.objectStore('presets').delete(id);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Cannot delete preset.'));
  });
  db.close();
}

export async function clearSessions(): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('sessions', 'readwrite');
  tx.objectStore('sessions').clear();
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Cannot clear history.'));
  });
  db.close();
}

export async function clearAllData(): Promise<void> {
  await clearSessions();
  const db = await openDatabase();
  const tx = db.transaction('presets', 'readwrite');
  tx.objectStore('presets').clear();
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Cannot clear presets.'));
  });
  db.close();
  localStorage.removeItem(SETTINGS_KEY);
  localStorage.removeItem(TIMER_KEY);
}

export async function exportBackup(settings: Settings, timer: TimerSnapshot): Promise<Blob> {
  const payload: BackupPayload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings,
    timer,
    sessions: await listSessions(),
    presets: await listPresets(),
  };
  return new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
}

export async function importBackup(file: File): Promise<BackupPayload> {
  const parsed = JSON.parse(await file.text()) as Partial<BackupPayload>;
  if (parsed.schemaVersion !== 1 || !parsed.settings || !Array.isArray(parsed.sessions) || !Array.isArray(parsed.presets)) {
    throw new Error('Tệp sao lưu không hợp lệ hoặc không tương thích.');
  }
  const db = await openDatabase();
  const tx = db.transaction(['sessions', 'presets'], 'readwrite');
  const sessions = tx.objectStore('sessions');
  const presets = tx.objectStore('presets');
  sessions.clear();
  presets.clear();
  parsed.sessions.forEach((item) => sessions.put(item));
  parsed.presets.forEach((item) => presets.put(item));
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Cannot restore backup.'));
    tx.onabort = () => reject(tx.error ?? new Error('Restore aborted.'));
  });
  db.close();
  saveSettings({ ...DEFAULT_SETTINGS, ...parsed.settings });
  if (parsed.timer) saveTimer({ ...DEFAULT_TIMER, ...parsed.timer });
  return parsed as BackupPayload;
}
