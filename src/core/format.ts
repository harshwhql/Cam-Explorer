// Deterministic time formatting (no locale dependence, so it is testable and consistent
// across devices). Pure.

const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);

export interface ClockOptions {
  hour24: boolean;
  seconds: boolean;
}

/** Format a wall-clock time, e.g. "14:05", "2:05 PM", "14:05:09". */
export function formatClock(ms: number, opts: ClockOptions): string {
  const d = new Date(ms);
  const h = d.getHours();
  const m = d.getMinutes();
  const s = d.getSeconds();
  if (opts.hour24) {
    const base = `${pad(h)}:${pad(m)}`;
    return opts.seconds ? `${base}:${pad(s)}` : base;
  }
  const ampm = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const base = `${h12}:${pad(m)}`;
  return `${opts.seconds ? `${base}:${pad(s)}` : base} ${ampm}`;
}

/**
 * Short, human relative time: "now", "3m ago", "2h ago", "Yesterday 14:05", or a date.
 * `clock` controls the embedded time format.
 */
export function formatRelative(ms: number, now: number, clock: ClockOptions): string {
  const diff = now - ms;
  if (diff < 0) return 'now';
  const sec = Math.floor(diff / 1000);
  if (sec < 45) return 'now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 12) return `${hr}h ago`;

  const then = new Date(ms);
  const today = new Date(now);
  const sameDay = then.toDateString() === today.toDateString();
  const yesterday = new Date(now - 24 * 60 * 60 * 1000).toDateString() === then.toDateString();
  const time = formatClock(ms, clock);
  if (sameDay) return time;
  if (yesterday) return `Yesterday ${time}`;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${then.getDate()} ${months[then.getMonth()]} ${time}`;
}

/**
 * Ultra-compact age for dense badges: "now", "3m", "2h". Returns '' when the time is in the
 * future or older than `maxMs` (default 24 h), so a tile can hide a stale badge.
 */
export function formatAgoShort(ms: number, now: number, maxMs = 24 * 60 * 60 * 1000): string {
  const diff = now - ms;
  if (diff < 0 || diff > maxMs) return '';
  const sec = Math.floor(diff / 1000);
  if (sec < 45) return 'now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  return `${hr}h`;
}

/** Duration like "4s", "2m 10s", "1h 3m". For short episodes. */
export function formatDuration(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  if (min < 60) return rem ? `${min}m ${rem}s` : `${min}m`;
  const hr = Math.floor(min / 60);
  const rm = min % 60;
  return rm ? `${hr}h ${rm}m` : `${hr}h`;
}
