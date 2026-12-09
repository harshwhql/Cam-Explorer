// Insights over the local motion log — counts, busiest camera, and a shareable text report.
// Pure and deterministic. Camera id + timestamps only; nothing here reaches the network.

import { type ClockOptions, formatClock, formatDuration } from './format';
import type { MotionEvent } from './motionLog';

export interface CameraActivity {
  cameraId: string;
  /** Episodes that started within the window. */
  count: number;
  /** Total time in motion within the window (open episodes counted up to `now`). */
  activeMs: number;
  /** Most recent episode start (ms). */
  lastStart: number;
}

export interface ActivitySummary {
  /** Episodes started within the window. */
  total: number;
  /** Episodes still open right now. */
  activeNow: number;
  /** The camera with the most episodes (ties broken by more active time, then recency). */
  busiest: CameraActivity | null;
  /** Per-camera rollups, busiest first. */
  perCamera: CameraActivity[];
  windowMs: number;
}

export const DEFAULT_ACTIVITY_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface ActivityWindow {
  label: string;
  ms: number;
}

/** The time windows offered on the activity screen, shortest first. */
export const ACTIVITY_WINDOWS: ActivityWindow[] = [
  { label: '1 h', ms: 60 * 60 * 1000 },
  { label: '24 h', ms: DEFAULT_ACTIVITY_WINDOW_MS },
  { label: '7 d', ms: 7 * 24 * 60 * 60 * 1000 },
];

/** Human label for a window length: whole days past 24 h ("7 d"), otherwise hours ("1 h", "24 h"). */
export function windowLabel(windowMs: number): string {
  const h = Math.round(windowMs / 3_600_000);
  if (h >= 48 && h % 24 === 0) return `${h / 24} d`;
  return h === 1 ? '1 h' : `${h} h`;
}

/** Episodes whose start falls within the last `windowMs` (unsorted; preserves log order). */
export function eventsWithin(log: MotionEvent[], now: number, windowMs = DEFAULT_ACTIVITY_WINDOW_MS): MotionEvent[] {
  const windowStart = now - windowMs;
  return log.filter((e) => e.start >= windowStart);
}

/** Milliseconds a single episode spent in motion inside [windowStart, now]. */
function activeWithin(event: MotionEvent, windowStart: number, now: number): number {
  const end = event.end ?? now;
  const from = Math.max(event.start, windowStart);
  const to = Math.min(end, now);
  return to > from ? to - from : 0;
}

/** Roll the log up into per-camera counts and a fleet summary over the last `windowMs`. */
export function summarizeActivity(log: MotionEvent[], now: number, windowMs = DEFAULT_ACTIVITY_WINDOW_MS): ActivitySummary {
  const windowStart = now - windowMs;
  const byCamera = new Map<string, CameraActivity>();
  let total = 0;
  let activeNow = 0;

  for (const e of log) {
    if (e.start < windowStart) continue;
    total += 1;
    if (e.end === null) activeNow += 1;
    const cur = byCamera.get(e.cameraId) ?? { cameraId: e.cameraId, count: 0, activeMs: 0, lastStart: 0 };
    cur.count += 1;
    cur.activeMs += activeWithin(e, windowStart, now);
    if (e.start > cur.lastStart) cur.lastStart = e.start;
    byCamera.set(e.cameraId, cur);
  }

  const perCamera = [...byCamera.values()].sort(
    (a, b) => b.count - a.count || b.activeMs - a.activeMs || b.lastStart - a.lastStart,
  );

  return { total, activeNow, busiest: perCamera[0] ?? null, perCamera, windowMs };
}

/** Camera ids that have at least one logged episode, most-recent episode first (for filter chips). */
export function cameraIdsWithActivity(log: MotionEvent[]): string[] {
  const last = new Map<string, number>();
  for (const e of log) {
    const prev = last.get(e.cameraId);
    if (prev === undefined || e.start > prev) last.set(e.cameraId, e.start);
  }
  return [...last.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

/** Only the episodes for one camera. */
export function eventsForCamera(log: MotionEvent[], cameraId: string): MotionEvent[] {
  return log.filter((e) => e.cameraId === cameraId);
}

const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
function stamp(ms: number, clock: ClockOptions): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${formatClock(ms, clock)}`;
}

/**
 * A plain-text activity report for sharing/keeping. `nameOf` resolves a camera id to a label;
 * unknown ids fall back to "Camera removed". Lists what moved, how often and for how long —
 * on-device history only, nothing uploaded.
 */
export function buildActivityReport(
  log: MotionEvent[],
  now: number,
  clock: ClockOptions,
  nameOf: (cameraId: string) => string | undefined,
  windowMs = DEFAULT_ACTIVITY_WINDOW_MS,
): string {
  const header = `CamExplorer — recent activity\n${stamp(now, clock)} · last ${windowLabel(windowMs)}`;
  const s = summarizeActivity(log, now, windowMs);
  if (s.total === 0) return `${header}\n\nNo motion recorded in this window.`;

  const lines = s.perCamera.map((c) => {
    const name = nameOf(c.cameraId) ?? 'Camera removed';
    const times = `${c.count} event${c.count === 1 ? '' : 's'}`;
    const dur = c.activeMs > 0 ? `, ${formatDuration(c.activeMs)} in motion` : '';
    return `${name}\n  ${times}${dur}`;
  });

  const summary =
    `Total: ${s.total} event${s.total === 1 ? '' : 's'} across ${s.perCamera.length} camera${s.perCamera.length === 1 ? '' : 's'}` +
    (s.activeNow ? ` · ${s.activeNow} active now` : '');

  return `${header}\n\n${lines.join('\n')}\n\n${summary}`;
}
