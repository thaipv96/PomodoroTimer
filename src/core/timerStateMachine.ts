import type { TimerSnapshot } from '../types';
import { advanceTimer, pauseTimer, reconcileTimer, resetTimer, startTimer, switchMode } from './timerEngine';
import { durationFor } from './defaults';

export type TimerEvent =
  | { type: 'START'; now?: number }
  | { type: 'PAUSE'; now?: number }
  | { type: 'RESET' }
  | { type: 'SWITCH'; mode: TimerSnapshot['mode'] }
  | { type: 'TICK'; now?: number }
  | { type: 'SKIP' }
  | { type: 'COMPLETE' };

export function reduceTimer(timer: TimerSnapshot, event: TimerEvent, settings: Parameters<typeof durationFor>[1]): TimerSnapshot {
  switch (event.type) {
    case 'START': return startTimer(timer, event.now);
    case 'PAUSE': return pauseTimer(timer, event.now);
    case 'RESET': return resetTimer(timer, settings);
    case 'SWITCH': return switchMode(timer, event.mode, settings);
    case 'TICK': return reconcileTimer(timer, settings, event.now);
    case 'SKIP': return advanceTimer(timer, settings);
    case 'COMPLETE': return { ...timer, status: 'completed', remainingMs: 0, endTime: null };
    default: return timer;
  }
}
