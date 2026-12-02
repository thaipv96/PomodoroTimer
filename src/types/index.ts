export type TimerMode = 'focus' | 'shortBreak' | 'longBreak';
export type TimerStatus = 'idle' | 'running' | 'paused' | 'completed';
export type Theme = 'light' | 'dark' | 'system';
export type Language = 'vi' | 'en';

export interface Settings {
  focusDuration: number;
  shortBreakDuration: number;
  longBreakDuration: number;
  longBreakInterval: number;
  autoStartFocus: boolean;
  autoStartBreak: boolean;
  theme: Theme;
  language: Language;
  soundEnabled: boolean;
  notificationEnabled: boolean;
  confirmReset: boolean;
  confirmSkip: boolean;
}

export interface TimerSnapshot {
  mode: TimerMode;
  status: TimerStatus;
  remainingMs: number;
  endTime: number | null;
  completedFocusCount: number;
  sessionId: string | null;
  startedAt: number | null;
  plannedDurationMs: number;
}

export interface PomodoroSession {
  id: string;
  mode: TimerMode;
  startTime: number;
  endTime: number | null;
  plannedDuration: number;
  actualDuration: number;
  status: 'completed' | 'skipped' | 'cancelled';
}

export interface Preset {
  id: string;
  name: string;
  focusDuration: number;
  shortBreakDuration: number;
  longBreakDuration: number;
  longBreakInterval: number;
}
