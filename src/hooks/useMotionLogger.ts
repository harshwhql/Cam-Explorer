import { useEffect, useRef } from 'react';

import type { MotionMap } from '@/core/motion';
import { useMotionStore } from '@/storage/motionStore';
import { useMotionLogStore } from '@/storage/motionLogStore';

/**
 * Records motion episodes into the local history by diffing successive motion maps.
 * Does nothing while disabled, but keeps the last map so it resumes cleanly.
 */
export function useMotionLogger(enabled: boolean): void {
  const prev = useRef<MotionMap>({});
  useEffect(() => {
    if (!enabled) {
      prev.current = {};
      return;
    }
    // Catch up with whatever is active right now, then follow changes.
    const record = (next: MotionMap) => {
      useMotionLogStore.getState().record(prev.current, next);
      prev.current = next;
    };
    record(useMotionStore.getState().motion);
    const unsub = useMotionStore.subscribe((s) => record(s.motion));
    return () => {
      unsub();
      prev.current = {};
    };
  }, [enabled]);
}
