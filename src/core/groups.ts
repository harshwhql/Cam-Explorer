// Camera groups: named subsets of cameras used to filter the live grid. Pure + testable.
// Persisted config is untrusted, so everything here is defensive.
import { sanitizeIdList } from './arrange';
import type { Camera, CameraGroup } from './types';

export const GROUP_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
export const MAX_GROUPS = 24;
export const MAX_GROUP_NAME = 32;

export function newGroupId(): string {
  return `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function cleanName(raw: unknown, fallback = 'Group'): string {
  const name = (typeof raw === 'string' ? raw : '').trim().slice(0, MAX_GROUP_NAME);
  return name || fallback;
}

export function sanitizeGroups(raw: unknown): CameraGroup[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: CameraGroup[] = [];
  for (const g of raw) {
    if (typeof g !== 'object' || g === null) continue;
    const obj = g as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id : '';
    if (!GROUP_ID_RE.test(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name: cleanName(obj.name), cameraIds: sanitizeIdList(obj.cameraIds) });
    if (out.length >= MAX_GROUPS) break;
  }
  return out;
}

export function groupById(groups: readonly CameraGroup[], id: string | null): CameraGroup | undefined {
  if (!id) return undefined;
  return groups.find((g) => g.id === id);
}

/**
 * Cameras visible for the active group, preserving the incoming (arranged) order.
 * No active group, or one that no longer exists, shows every camera.
 */
export function visibleCameras(
  cameras: Camera[],
  groups: readonly CameraGroup[],
  activeGroupId: string | null,
): Camera[] {
  const group = groupById(groups, activeGroupId);
  if (!group) return cameras;
  const ids = new Set(group.cameraIds);
  return cameras.filter((c) => ids.has(c.id));
}

/** Cameras marked as favourites, preserving the incoming (arranged) order. */
export function favoriteCameras(cameras: Camera[], favorites: readonly string[]): Camera[] {
  if (favorites.length === 0) return [];
  const favs = new Set(favorites);
  return cameras.filter((c) => favs.has(c.id));
}

/** How many of a group's cameras still exist among the given cameras. */
export function groupCameraCount(group: CameraGroup, cameras: Camera[]): number {
  const present = new Set(cameras.map((c) => c.id));
  return group.cameraIds.reduce((n, id) => n + (present.has(id) ? 1 : 0), 0);
}

export function addGroup(groups: CameraGroup[], name: string): CameraGroup[] {
  if (groups.length >= MAX_GROUPS) return groups;
  return [...groups, { id: newGroupId(), name: cleanName(name), cameraIds: [] }];
}

export function removeGroup(groups: CameraGroup[], id: string): CameraGroup[] {
  return groups.filter((g) => g.id !== id);
}

export function renameGroup(groups: CameraGroup[], id: string, name: string): CameraGroup[] {
  return groups.map((g) => (g.id === id ? { ...g, name: cleanName(name, g.name) } : g));
}

/** Add or remove one camera from a group. */
export function toggleCameraInGroup(groups: CameraGroup[], groupId: string, cameraId: string): CameraGroup[] {
  return groups.map((g) => {
    if (g.id !== groupId) return g;
    const has = g.cameraIds.includes(cameraId);
    return { ...g, cameraIds: has ? g.cameraIds.filter((x) => x !== cameraId) : [...g.cameraIds, cameraId] };
  });
}

/** Move a group one step earlier (-1) or later (1) in the list. Out-of-range moves are a no-op. */
export function moveGroup(groups: CameraGroup[], id: string, dir: -1 | 1): CameraGroup[] {
  const i = groups.findIndex((g) => g.id === id);
  if (i < 0) return groups;
  const j = i + dir;
  if (j < 0 || j >= groups.length) return groups;
  const out = [...groups];
  [out[i], out[j]] = [out[j]!, out[i]!];
  return out;
}

/** True when a group can move in the given direction (i.e. it is not already at that end). */
export function canMoveGroup(groups: readonly CameraGroup[], id: string, dir: -1 | 1): boolean {
  const i = groups.findIndex((g) => g.id === id);
  if (i < 0) return false;
  const j = i + dir;
  return j >= 0 && j < groups.length;
}

/**
 * The active group after a change to the group list: keep it if it still exists, otherwise
 * fall back to "all cameras" (null).
 */
export function clampActiveGroup(groups: readonly CameraGroup[], activeGroupId: string | null): string | null {
  return groupById(groups, activeGroupId) ? activeGroupId : null;
}
