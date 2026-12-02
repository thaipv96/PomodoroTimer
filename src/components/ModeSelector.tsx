import type { TimerMode } from '../types';

interface Props {
  mode: TimerMode;
  onChange: (mode: TimerMode) => void;
  labels: Record<TimerMode, string>;
  disabled?: boolean;
}
export default function ModeSelector({ mode, onChange, labels, disabled }: Props) {
  return (
    <div className="mode-selector" role="group" aria-label="Timer mode">
      {(['focus', 'shortBreak', 'longBreak'] as TimerMode[]).map((item) => (
        <button key={item} className={`mode-button ${mode === item ? 'active' : ''}`}
          onClick={() => onChange(item)} disabled={disabled && mode === item}>
          {labels[item]}
        </button>
      ))}
    </div>
  );
}
