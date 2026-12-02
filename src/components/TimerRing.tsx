interface Props {
  remainingMs: number;
  totalMs: number;
  time: string;
  label: string;
}
export default function TimerRing({ remainingMs, totalMs, time, label }: Props) {
  const radius = 112;
  const circumference = 2 * Math.PI * radius;
  const progress = totalMs > 0 ? Math.min(1, Math.max(0, 1 - remainingMs / totalMs)) : 0;
  const offset = circumference * (1 - progress);
  return (
    <div className="timer-ring" aria-label={`${label}: ${time}`} role="timer">
      <svg viewBox="0 0 260 260" aria-hidden="true">
        <circle className="ring-track" cx="130" cy="130" r={radius} />
        <circle className="ring-progress" cx="130" cy="130" r={radius}
          strokeDasharray={circumference} strokeDashoffset={offset} />
      </svg>
      <div className="timer-readout">
        <span className="timer-digits">{time}</span>
        <span className="timer-label">{label}</span>
      </div>
    </div>
  );
}
