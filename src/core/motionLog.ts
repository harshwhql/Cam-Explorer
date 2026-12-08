// A rolling, local history of motion episodes, derived from successive motion-map snapshots.
// Camera id + timestamps only — never leaves the device. Pure + testable.
import type { MotionMap } from './motion';

export interface MotionEvent {
  /** Stable id: cameraId + episode start. */
  id: string;
  /** Camera id (deviceId:channel) — the same key the motion map uses. */
  cameraId: string;
  /** Episode start (ms). */
  start: number;
  /** Episode end (ms), or null while still active. */
  end: number | null;
}

export const MOTION_LOG_CAP = 200;
/** Drop events older than this (by end/start). */
export const MOTION_LOG_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const eventId = (cameraId: string, start: number) => `${cameraId}@${start}`;

/** The most recent still-open event for a camera, if any. */
function openIndex(log: MotionEvent[], cameraId: string): number {
  for (let i = log.length - 1; i >= 0; i--) {
    if (log[i]!.cameraId === cameraId && log[i]!.end === null) return i;
  }
  return -1;
}

/**
 * Fold one motion-map transition into the log.
 * New keys open an episode (using the recorder-reported `since`); removed keys close the
 * matching open episode at its last-seen time. Chronological order; capped by count.
 */
export function reduceMotionLog(log: MotionEvent[], prev: MotionMap, next: MotionMap, cap = MOTION_LOG_CAP): MotionEvent[] {
  let out = log;
  let copied = false;
  const mutate = () => {
    if (!copied) {
      out = [...log];
      copied = true;
    }
    return out;
  };

  // Opened or restarted episodes.
  for (const [key, entry] of Object.entries(next)) {
    const before = prev[key];
    if (before && before.since === entry.since) continue; // ongoing, unchanged
    if (before && before.since !== entry.since) {
      // Episode restarted without a gap we observed: close the old one first.
      const arr = mutate();
      const oi = openIndex(arr, key);
      if (oi >= 0) arr[oi] = { ...arr[oi]!, end: before.lastSeen };
    }
    const arr = mutate();
    if (openIndex(arr, key) >= 0) continue; // already tracking this episode
    arr.push({ id: eventId(key, entry.since), cameraId: key, start: entry.since, end: null });
  }

  // Closed episodes (present before, gone now).
  for (const [key, entry] of Object.entries(prev)) {
    if (next[key]) continue;
    const arr = mutate();
    const oi = openIndex(arr, key);
    if (oi >= 0) arr[oi] = { ...arr[oi]!, end: entry.lastSeen };
  }

  if (!copied) return log;
  if (out.length > cap) out = out.slice(out.length - cap);
  return out;
}

/** Remove events that ended (or, if open, started) before the age cutoff. */
export function pruneMotionLog(log: MotionEvent[], now: number, maxAgeMs = MOTION_LOG_MAX_AGE_MS): MotionEvent[] {
  const cutoff = now - maxAgeMs;
  const kept = log.filter((e) => (e.end ?? e.start) >= cutoff);
  return kept.length === log.length ? log : kept;
}

/** Newest first, for display. */
export function recentFirst(log: MotionEvent[]): MotionEvent[] {
  return [...log].sort((a, b) => b.start - a.start);
}

/** How many episodes started within the last `windowMs`. */
export function recentMotionCount(log: MotionEvent[], now: number, windowMs: number): number {
  const since = now - windowMs;
  return log.reduce((n, e) => n + (e.start >= since ? 1 : 0), 0);
}

/**
 * Most recent time motion was *seen* per camera (ms): the latest episode end, or its start if
 * still open. Keyed by cameraId. For the grid's "last motion" badge.
 */
export function lastMotionByCamera(log: MotionEvent[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of log) {
    const seen = e.end ?? e.start;
    const prev = out[e.cameraId];
    if (prev === undefined || seen > prev) out[e.cameraId] = seen;
  }
  return out;
}

/** Validate a persisted log (untrusted). */
export function sanitizeMotionLog(raw: unknown, cap = MOTION_LOG_CAP): MotionEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: MotionEvent[] = [];
  for (const e of raw) {
    if (typeof e !== 'object' || e === null) continue;
    const obj = e as Record<string, unknown>;
    const cameraId = typeof obj.cameraId === 'string' ? obj.cameraId : '';
    const start = typeof obj.start === 'number' && Number.isFinite(obj.start) ? obj.start : NaN;
    const end = obj.end === null ? null : typeof obj.end === 'number' && Number.isFinite(obj.end) ? obj.end : null;
    if (!cameraId || Number.isNaN(start)) continue;
    out.push({ id: eventId(cameraId, start), cameraId, start, end });
    if (out.length >= cap) break;
  }
  return out;
}
