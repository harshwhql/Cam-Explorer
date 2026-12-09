import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import type { MotionMap } from '@/core/motion';
import {
  MOTION_LOG_CAP,
  pruneMotionLog,
  reduceMotionLog,
  sanitizeMotionLog,
  type MotionEvent,
} from '@/core/motionLog';
import { unwrap, wrap } from '@/core/schema';

export const MOTIONLOG_KEY = 'camx.motionlog';

/**
 * Persisted, local-only history of motion episodes. Fed by useMotionLogger from the live
 * motion map; read by the Recent Activity screen and the grid badge.
 */
interface MotionLogStore {
  hydrated: boolean;
  log: MotionEvent[];
  hydrate(): Promise<void>;
  /** Fold one motion-map transition into the log. */
  record(prev: MotionMap, next: MotionMap, now?: number): void;
  clearAll(): Promise<void>;
  /** Forget one camera's episodes, keeping the rest. */
  clearCamera(cameraId: string): void;
}

let timer: ReturnType<typeof setTimeout> | undefined;
function persistSoon(log: MotionEvent[]) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    AsyncStorage.setItem(MOTIONLOG_KEY, wrap(log)).catch(() => undefined);
  }, 1500);
}

export const useMotionLogStore = create<MotionLogStore>((set, get) => ({
  hydrated: false,
  log: [],

  async hydrate() {
    let log: MotionEvent[] = [];
    try {
      log = pruneMotionLog(sanitizeMotionLog(unwrap(await AsyncStorage.getItem(MOTIONLOG_KEY))), Date.now());
    } catch {
      // A corrupt log must never block the app.
    }
    set({ log, hydrated: true });
  },

  record(prev, next, now = Date.now()) {
    const folded = reduceMotionLog(get().log, prev, next, MOTION_LOG_CAP);
    const pruned = pruneMotionLog(folded, now);
    if (pruned === get().log) return;
    set({ log: pruned });
    persistSoon(pruned);
  },

  async clearAll() {
    set({ log: [] });
    await AsyncStorage.removeItem(MOTIONLOG_KEY).catch(() => undefined);
  },

  clearCamera(cameraId) {
    const next = get().log.filter((e) => e.cameraId !== cameraId);
    if (next.length === get().log.length) return;
    set({ log: next });
    persistSoon(next);
  },
}));
