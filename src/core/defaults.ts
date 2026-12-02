import type { Settings, TimerSnapshot } from '../types';

export const DEFAULT_SETTINGS: Settings = {
  focusDuration: 25,
  shortBreakDuration: 5,
  longBreakDuration: 15,
  longBreakInterval: 4,
  autoStartFocus: false,
  autoStartBreak: false,
  theme: 'system',
  language: 'vi',
  soundEnabled: true,
  notificationEnabled: false,
  confirmReset: true,
  confirmSkip: true,
};

export const DEFAULT_TIMER: TimerSnapshot = {
  mode: 'focus',
  status: 'idle',
  remainingMs: 25 * 60_000,
  endTime: null,
  completedFocusCount: 0,
  sessionId: null,
  startedAt: null,
  plannedDurationMs: 25 * 60_000,
};

export function durationFor(mode: TimerSnapshot['mode'], settings: Settings): number {
  const minutes = mode === 'focus'
    ? settings.focusDuration
    : mode === 'shortBreak'
      ? settings.shortBreakDuration
      : settings.longBreakDuration;
  return minutes * 60_000;
}
