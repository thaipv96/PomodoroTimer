let context: AudioContext | null = null;

export async function playCompletionSound(): Promise<void> {
  try {
    const AudioContextClass = window.AudioContext;
    if (!AudioContextClass) return;
    context ??= new AudioContextClass();
    if (context.state === 'suspended') await context.resume();
    const now = context.currentTime;
    [660, 880].forEach((frequency, index) => {
      const oscillator = context!.createOscillator();
      const gain = context!.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, now + index * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.12, now + index * 0.16 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.16 + 0.22);
      oscillator.connect(gain);
      gain.connect(context!.destination);
      oscillator.start(now + index * 0.16);
      oscillator.stop(now + index * 0.16 + 0.24);
    });
  } catch {
    // Audio is best-effort; timer operation must never depend on it.
  }
}

export async function requestNotifications(): Promise<boolean> {
  if (!('Notification' in window)) return false;
  const permission = await Notification.requestPermission();
  return permission === 'granted';
}

export function notifyCompletion(title: string, body: string): void {
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body, icon: '/icons/icon-192.svg', tag: 'pomodoro-session' });
    } catch {
      // Notification may be unavailable in installed/browser contexts.
    }
  }
}
