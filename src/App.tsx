import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Settings2, Maximize2, Minimize2, Sun, Moon, Monitor, Play, Pause,
  RotateCcw, SkipForward, Clock3, CheckCircle2, Volume2, X,
} from 'lucide-react';
import TimerRing from './components/TimerRing';
import ModeSelector from './components/ModeSelector';
import SettingsPanel from './components/SettingsPanel';
import type { PomodoroSession, Settings, TimerMode, TimerSnapshot } from './types';
import { DEFAULT_SETTINGS, DEFAULT_TIMER, durationFor } from './core/defaults';
import { advanceTimer, getRemainingMs, pauseTimer, reconcileTimer, resetTimer, startTimer, switchMode } from './core/timerEngine';
import { loadSettings, loadTimer, saveSettings, saveTimer, listSessions, saveSession, clearSessions, exportBackup, importBackup } from './storage/database';
import { t } from './i18n/translations';
import { formatTime, sameLocalDay } from './services/format';
import { notifyCompletion, playCompletionSound, requestNotifications } from './services/audioService';
import { useTheme } from './hooks/useTheme';
import { useFullscreen } from './hooks/useFullscreen';
import { useWakeLock } from './hooks/useWakeLock';

export default function App() {
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [timer, setTimer] = useState<TimerSnapshot>(() => loadTimer());
  const [now, setNow] = useState(Date.now());
  const [sessions, setSessions] = useState<PomodoroSession[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [fullscreenMode, setFullscreenMode] = useState(false);
  const { toggle: toggleFullscreen } = useFullscreen();
  const completionHandled = useRef<string | null>(null);
  const lastSaved = useRef('');
  const tr = useCallback((key: Parameters<typeof t>[1]) => t(settings.language, key), [settings.language]);

  useTheme(settings.theme);
  useWakeLock(timer.status === 'running');

  const remaining = getRemainingMs(timer, now);
  const duration = timer.plannedDurationMs || durationFor(timer.mode, settings);
  const todaySessions = useMemo(() => sessions.filter((s) => s.status === 'completed' && sameLocalDay(s.startTime, now)), [sessions, now]);
  const focusTodayMs = todaySessions.filter((s) => s.mode === 'focus').reduce((sum, s) => sum + s.actualDuration, 0);
  const labels: Record<TimerMode, string> = useMemo(() => ({
    focus: tr('focus'), shortBreak: tr('shortBreak'), longBreak: tr('longBreak'),
  }), [tr]);

  useEffect(() => {
    void listSessions().then(setSessions).catch(() => undefined);
  }, []);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    const serialized = JSON.stringify(timer);
    if (serialized !== lastSaved.current) {
      saveTimer(timer);
      lastSaved.current = serialized;
    }
  }, [timer]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        const reconciled = reconcileTimer(loadTimer(), Date.now());
        setTimer(reconciled);
        setNow(Date.now());
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [settings]);

  useEffect(() => {
    if (timer.status !== 'running' || remaining > 0) return;
    const sessionId = timer.sessionId ?? `completed-${timer.startedAt ?? Date.now()}`;
    if (completionHandled.current === sessionId) return;
    completionHandled.current = sessionId;
    const endedAt = Date.now();
    const session: PomodoroSession = {
      id: sessionId,
      mode: timer.mode,
      startTime: timer.startedAt ?? endedAt - duration,
      endTime: endedAt,
      plannedDuration: timer.plannedDurationMs,
      actualDuration: timer.plannedDurationMs,
      status: 'completed',
    };
    void saveSession(session).then(() => listSessions()).then(setSessions).catch(() => undefined);
    const completed = { ...timer, status: 'completed' as const, remainingMs: 0, endTime: null };
    setTimer(completed);
    if (settings.soundEnabled) void playCompletionSound();
    if (settings.notificationEnabled) notifyCompletion('Pomodoro', `${labels[timer.mode]} — ${tr('completed')}`);
    setToast(`${labels[timer.mode]} · ${tr('completed')}`);
    window.setTimeout(() => setToast(''), 2800);
    const next = advanceTimer(completed, settings);
    const shouldAutoStart = next.mode === 'focus' ? settings.autoStartFocus : settings.autoStartBreak;
    setTimer(shouldAutoStart ? startTimer(next) : next);
  }, [remaining, timer, settings, duration, labels, tr]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const key = event.key.toLowerCase();
      if (key === ' ' ) { event.preventDefault(); toggleTimer(); }
      if (key === 'r') resetCurrent();
      if (key === 's') skipCurrent();
      if (key === 'f') void toggleFullscreen();
      if (key === '1') changeMode('focus');
      if (key === '2') changeMode('shortBreak');
      if (key === '3') changeMode('longBreak');
      if (key === 't') cycleTheme();
      if (key === 'escape' && fullscreenMode) setFullscreenMode(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2600);
  };

  function toggleTimer() {
    if (timer.status === 'running') {
      setTimer(pauseTimer(timer));
    } else {
      completionHandled.current = null;
      setTimer(startTimer(timer));
    }
  }

  function resetCurrent() {
    if (settings.confirmReset && timer.status !== 'idle' && !window.confirm(tr('confirmReset'))) return;
    if (timer.sessionId && timer.startedAt) {
      const item: PomodoroSession = {
        id: timer.sessionId, mode: timer.mode, startTime: timer.startedAt, endTime: Date.now(),
        plannedDuration: timer.plannedDurationMs,
        actualDuration: Math.max(0, timer.plannedDurationMs - remaining),
        status: 'cancelled',
      };
      void saveSession(item).then(() => listSessions()).then(setSessions).catch(() => undefined);
    }
    completionHandled.current = null;
    setTimer(resetTimer(timer, settings));
  }

  function skipCurrent() {
    if (settings.confirmSkip && timer.status !== 'idle' && !window.confirm(tr('confirmSkip'))) return;
    if (timer.sessionId && timer.startedAt) {
      const item: PomodoroSession = {
        id: timer.sessionId, mode: timer.mode, startTime: timer.startedAt, endTime: Date.now(),
        plannedDuration: timer.plannedDurationMs,
        actualDuration: Math.max(0, timer.plannedDurationMs - remaining),
        status: 'skipped',
      };
      void saveSession(item).then(() => listSessions()).then(setSessions).catch(() => undefined);
    }
    completionHandled.current = null;
    setTimer(advanceTimer(timer, settings));
  }

  function changeMode(mode: TimerMode) {
    completionHandled.current = null;
    setTimer(switchMode(timer, mode, settings));
  }

  function updateSettings(next: Settings) {
    setSettings(next);
    if (next.notificationEnabled && !settings.notificationEnabled) {
      void requestNotifications().then((granted) => {
        if (!granted) {
          setSettings((current) => ({ ...current, notificationEnabled: false }));
          showToast('Trình duyệt chưa cấp quyền thông báo.');
        }
      });
    }
    if (timer.status === 'idle') {
      const nextDuration = durationFor(timer.mode, next);
      setTimer((current) => ({ ...current, remainingMs: nextDuration, plannedDurationMs: nextDuration }));
    }
  }

  function cycleTheme() {
    const order: Settings['theme'][] = ['system', 'light', 'dark'];
    const next = order[(order.indexOf(settings.theme) + 1) % order.length];
    updateSettings({ ...settings, theme: next });
  }

  async function handleExport() {
    try {
      const blob = await exportBackup(settings, timer);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `pomodoro-backup-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      showToast(tr('saved'));
    } catch { showToast(tr('error')); }
  }

  async function handleImport(file: File) {
    if (!window.confirm(tr('restoreConfirm'))) return;
    try {
      const restored = await importBackup(file);
      setSettings(restored.settings);
      setTimer(restored.timer);
      setSessions(restored.sessions);
      showToast(tr('backupSuccess'));
    } catch (error) {
      showToast(error instanceof Error ? error.message : tr('error'));
    }
  }

  async function handleClear() {
    if (!window.confirm(tr('clearConfirm'))) return;
    await clearSessions();
    setSessions([]);
    showToast(tr('saved'));
  }

  function handleDefaults() {
    if (!window.confirm('Khôi phục toàn bộ cài đặt mặc định?')) return;
    setSettings(DEFAULT_SETTINGS);
    setTimer(DEFAULT_TIMER);
    completionHandled.current = null;
  }

  const modeLabel = timer.mode === 'focus' ? tr('focusLabel') : tr('breakLabel');
  const rootClass = `app-shell ${fullscreenMode ? 'focus-only' : ''}`;
  const isDark = document.documentElement.dataset.theme === 'dark';

  return (
    <main className={rootClass}>
      {!fullscreenMode && (
        <header className="topbar">
          <a className="brand" href="./" aria-label="Pomodoro home">
            <span className="brand-mark"><span/></span><span>POMODORO</span>
          </a>
          <div className="top-actions">
            <button className="icon-button" onClick={cycleTheme} title="Change theme" aria-label="Change theme">
              {settings.theme === 'system' ? <Monitor size={19}/> : isDark ? <Sun size={19}/> : <Moon size={19}/>}
            </button>
            <button className="icon-button" onClick={() => setSettingsOpen(true)} title={tr('settings')} aria-label={tr('settings')}><Settings2 size={19}/></button>
          </div>
        </header>
      )}

      <section className="workspace">
        <div className="timer-card">
          <div className="timer-heading">
            <p className="eyebrow">{timer.status === 'idle' ? tr('ready') : timer.status === 'paused' ? tr('pause').toUpperCase() : modeLabel}</p>
            <ModeSelector mode={timer.mode} onChange={changeMode} labels={labels}/>
          </div>

          <TimerRing remainingMs={remaining} totalMs={duration} time={formatTime(remaining)} label={modeLabel}/>

          <div className="session-progress">
            <span>{tr('session')} {timer.completedFocusCount % settings.longBreakInterval + 1} / {settings.longBreakInterval}</span>
            <div className="session-dots">
              {Array.from({ length: settings.longBreakInterval }, (_, index) => (
                <span key={index} className={index < timer.completedFocusCount % settings.longBreakInterval ? 'filled' : ''}/>
              ))}
            </div>
          </div>

          <div className="timer-controls">
            <button className="primary-button" onClick={toggleTimer}>
              {timer.status === 'running' ? <Pause size={19} fill="currentColor"/> : <Play size={19} fill="currentColor"/>}
              {timer.status === 'running' ? tr('pause') : timer.status === 'paused' ? tr('resume') : tr('start')}
            </button>
            <button className="control-button" onClick={resetCurrent} aria-label={tr('reset')} title={tr('reset')}><RotateCcw size={19}/></button>
            <button className="control-button" onClick={skipCurrent} aria-label={tr('skip')} title={tr('skip')}><SkipForward size={19}/></button>
          </div>

          <div className="timer-footer">
            <button className="subtle-button" onClick={() => setFullscreenMode((v) => !v)}>
              {fullscreenMode ? <Minimize2 size={16}/> : <Maximize2 size={16}/>}
              {fullscreenMode ? tr('exitFullscreen') : tr('fullscreen')}
            </button>
            <span className="keyboard-hint">SPACE · R · S · F</span>
          </div>
        </div>

        {!fullscreenMode && (
          <aside className="insights">
            <div className="insight-card">
              <div className="insight-icon"><CheckCircle2 size={18}/></div>
              <div><span className="insight-value">{todaySessions.length}</span><span className="insight-label">{tr('completedToday')}</span></div>
            </div>
            <div className="insight-card">
              <div className="insight-icon"><Clock3 size={18}/></div>
              <div><span className="insight-value">{Math.floor(focusTodayMs / 60_000)} <small>{tr('minutes')}</small></span><span className="insight-label">{tr('focusToday')}</span></div>
            </div>
            <div className="history-card">
              <div className="history-heading"><h3>{tr('recentSessions')}</h3><span>{sessions.length}</span></div>
              {sessions.length === 0 ? <p className="empty-state">{tr('noSessions')}</p> : (
                <div className="history-list">
                  {sessions.slice(0, 5).map((session) => (
                    <div className="history-item" key={session.id}>
                      <span className={`history-dot ${session.mode}`}/>
                      <div className="history-detail">
                        <strong>{labels[session.mode]}</strong>
                        <span>{new Date(session.startTime).toLocaleString(settings.language === 'vi' ? 'vi-VN' : 'en-US', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' })}</span>
                      </div>
                      <span className="history-duration">{Math.round(session.actualDuration / 60_000)}m</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="privacy-note"><Volume2 size={15}/><span>{settings.soundEnabled ? 'Sound enabled' : 'Sound muted'} · Local data only</span></div>
          </aside>
        )}
      </section>

      {fullscreenMode && (
        <button className="exit-focus" onClick={() => setFullscreenMode(false)} aria-label={tr('exitFullscreen')}><X size={19}/></button>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
      {settingsOpen && <SettingsPanel settings={settings} onChange={updateSettings} onClose={() => setSettingsOpen(false)}
        onExport={() => void handleExport()} onImport={(file) => void handleImport(file)}
        onClear={() => void handleClear()} onDefaults={handleDefaults}/>}
      <footer className="app-footer"><span>Pomodoro 1.0.0</span><span>Focus better. Do more.</span></footer>
    </main>
  );
}
