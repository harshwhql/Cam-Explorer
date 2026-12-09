// Pure helpers for managing a camera's saved PTZ presets (the user's local labels).
// The recorder owns the actual positions by slot number; these functions only arrange the labels.

import type { PtzPreset } from './types';

/** How many presets we let a single camera keep (keeps the UI and recorder tidy). */
export const MAX_PRESETS = 6;
/** Recorder preset slots are 1–255. */
export const MAX_SLOT = 255;

/** Lowest slot number (1..MAX_SLOT) not already used in `list`, or null if none is free. */
export function nextFreeSlot(list: PtzPreset[]): number | null {
  const used = new Set(list.map((p) => p.slot));
  for (let s = 1; s <= MAX_SLOT; s++) if (!used.has(s)) return s;
  return null;
}

/**
 * Add a preset with the next free slot and a label (falling back to "Preset N"). Returns the new
 * list and the chosen preset, or null when the camera is already at MAX_PRESETS or no slot is free.
 */
export function addPreset(list: PtzPreset[], name?: string): { list: PtzPreset[]; preset: PtzPreset } | null {
  if (list.length >= MAX_PRESETS) return null;
  const slot = nextFreeSlot(list);
  if (slot === null) return null;
  const label = (name ?? '').trim() || `Preset ${slot}`;
  const preset: PtzPreset = { slot, name: label.slice(0, 40) };
  return { list: [...list, preset].sort((a, b) => a.slot - b.slot), preset };
}

/** Remove the preset in `slot`. Returns the same array reference when nothing changed. */
export function removePreset(list: PtzPreset[], slot: number): PtzPreset[] {
  const out = list.filter((p) => p.slot !== slot);
  return out.length === list.length ? list : out;
}

/** Rename the preset in `slot` (empty name is ignored). Returns the same reference when unchanged. */
export function renamePreset(list: PtzPreset[], slot: number, name: string): PtzPreset[] {
  const label = name.trim();
  if (!label) return list;
  let changed = false;
  const out = list.map((p) => {
    if (p.slot !== slot || p.name === label) return p;
    changed = true;
    return { ...p, name: label.slice(0, 40) };
  });
  return changed ? out : list;
}

/** The presets saved for one camera (always a fresh, possibly empty array). */
export function presetsFor(map: Record<string, PtzPreset[]>, cameraId: string): PtzPreset[] {
  return map[cameraId] ?? [];
}

/**
 * Return a new map with `cameraId`'s presets replaced. An empty list drops the key entirely, so the
 * stored map does not accumulate empty entries for cameras whose presets were all removed.
 */
export function setPresetsFor(
  map: Record<string, PtzPreset[]>,
  cameraId: string,
  list: PtzPreset[],
): Record<string, PtzPreset[]> {
  const next = { ...map };
  if (list.length === 0) delete next[cameraId];
  else next[cameraId] = list;
  return next;
}
