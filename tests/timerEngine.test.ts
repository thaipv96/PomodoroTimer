import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, DEFAULT_TIMER } from '../src/core/defaults';
import { getRemainingMs, startTimer, pauseTimer, advanceTimer, reconcileTimer } from '../src/core/timerEngine';

describe('timer engine', () => {
  it('starts against an absolute end timestamp', () => {
    const timer = startTimer(DEFAULT_TIMER, 1000);
    expect(timer.status).toBe('running');
    expect(timer.endTime).toBe(1_501_000);
    expect(getRemainingMs(timer, 2000)).toBe(1_499_000);
  });

  it('pauses and preserves remaining time', () => {
    const running = startTimer(DEFAULT_TIMER, 1000);
    const paused = pauseTimer(running, 11_000);
    expect(paused.status).toBe('paused');
    expect(paused.remainingMs).toBe(1_490_000);
    expect(paused.endTime).toBeNull();
  });

  it('reconciles an expired timer', () => {
    const running = startTimer(DEFAULT_TIMER, 1000);
    const completed = reconcileTimer(running, 1_600_000);
    expect(completed.status).toBe('completed');
    expect(completed.remainingMs).toBe(0);
  });

  it('uses a long break after the configured focus interval', () => {
    const timer = { ...DEFAULT_TIMER, completedFocusCount: 3 };
    const next = advanceTimer(timer, DEFAULT_SETTINGS);
    expect(next.mode).toBe('longBreak');
    expect(next.completedFocusCount).toBe(4);
  });
});
