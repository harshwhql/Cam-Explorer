// Ranking for the quick camera switcher. Matches on camera name, device name, or the
// 1-based grid number. Pure + testable — no React, no platform APIs.
import type { Camera } from './types';

export interface CameraRef {
  camera: Camera;
  /** 1-based position in the grid order (what the user sees / types). */
  number: number;
}

const norm = (s: string) => s.toLowerCase().trim();

/** Does `haystack` contain `needle` at a word boundary (start of a word)? */
function matchesWordStart(haystack: string, needle: string): boolean {
  if (haystack.startsWith(needle)) return true;
  let i = haystack.indexOf(` ${needle}`);
  return i >= 0;
}

/** 0 = no match; higher = better. */
function score(ref: CameraRef, q: string): number {
  const name = norm(ref.camera.name);
  const device = norm(ref.camera.deviceName);

  // Pure-number query: match the grid number, best when exact.
  if (/^\d+$/.test(q)) {
    const n = Number(q);
    if (ref.number === n) return 100;
    if (String(ref.number).startsWith(q)) return 60;
    // fall through so "2" can still match "Camera 2" etc.
  }

  if (name === q) return 95;
  if (name.startsWith(q)) return 85;
  if (matchesWordStart(name, q)) return 75;
  if (name.includes(q)) return 55;
  if (device.startsWith(q)) return 45;
  if (device.includes(q)) return 35;
  if (`${ref.number}`.includes(q)) return 20;
  return 0;
}

/**
 * Filter + rank cameras for a query. Empty query returns the list unchanged (grid order).
 * Results are sorted by score (desc), ties broken by grid number (asc) for a stable list.
 */
export function rankCameras(items: CameraRef[], query: string): CameraRef[] {
  const q = norm(query);
  if (!q) return items;
  return items
    .map((ref) => ({ ref, s: score(ref, q) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.ref.number - b.ref.number)
    .map((x) => x.ref);
}
