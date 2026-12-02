import type { Settings, TimerMode, TimerSnapshot } from '../types';
import { durationFor } from './defaults';

export function getRemainingMs(timer: TimerSnapshot, now = Date.now()): number {
  if (timer.status === 'running' && timer.endTime !== null) {
    return Math.max(0, timer.endTime - now);
  }
  return Math.max(0, timer.remainingMs);
}

export function startTimer(timer: TimerSnapshot, now = Date.now()): TimerSnapshot {
  if (timer.status === 'running') return timer;
  const remaining = getRemainingMs(timer, now);
  return {
    ...timer,
    status: 'running',
    remainingMs: remaining,
    endTime: now + remaining,
    startedAt: timer.startedAt ?? now,
    sessionId: timer.sessionId ?? crypto.randomUUID(),
  };
}

export function pauseTimer(timer: TimerSnapshot, now = Date.now()): TimerSnapshot {
  if (timer.status !== 'running') return timer;
  const remaining = getRemainingMs(timer, now);
  return { ...timer, status: 'paused', remainingMs: remaining, endTime: null };
}

export function resetTimer(timer: TimerSnapshot, settings: Settings): TimerSnapshot {
  const duration = durationFor(timer.mode, settings);
  return {
    ...timer,
    status: 'idle',
    remainingMs: duration,
    plannedDurationMs: duration,
    endTime: null,
    startedAt: null,
    sessionId: null,
  };
}

export function switchMode(timer: TimerSnapshot, mode: TimerMode, settings: Settings): TimerSnapshot {
  const duration = durationFor(mode, settings);
  return {
    ...timer,
    mode,
    status: 'idle',
    remainingMs: duration,
    plannedDurationMs: duration,
    endTime: null,
    startedAt: null,
    sessionId: null,
  };
}

export function reconcileTimer(timer: TimerSnapshot, now = Date.now()): TimerSnapshot {
  if (timer.status !== 'running' || timer.endTime === null) return timer;
  if (timer.endTime > now) return timer;
  return {
    ...timer,
    status: 'completed',
    remainingMs: 0,
    endTime: null,
  };
}

export function nextMode(timer: TimerSnapshot, settings: Settings): TimerMode {
  if (timer.mode === 'focus') {
    const nextCount = timer.completedFocusCount + 1;
    return nextCount % settings.longBreakInterval === 0 ? 'longBreak' : 'shortBreak';
  }
  return 'focus';
}

export function advanceTimer(timer: TimerSnapshot, settings: Settings): TimerSnapshot {
  const next = nextMode(timer, settings);
  const completedFocusCount = timer.mode === 'focus'
    ? timer.completedFocusCount + 1
    : timer.completedFocusCount;
  const duration = durationFor(next, settings);
  return {
    ...timer,
    mode: next,
    status: 'idle',
    remainingMs: duration,
    plannedDurationMs: duration,
    endTime: null,
    startedAt: null,
    sessionId: null,
    completedFocusCount,
  };
}
