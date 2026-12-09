import AsyncStorage from '@react-native-async-storage/async-storage';

import type { MotionMap } from '@/core/motion';
import { wrap } from '@/core/schema';
import { MOTIONLOG_KEY, useMotionLogStore } from '@/storage/motionLogStore';

const map = (entries: Record<string, [number, number]>): MotionMap =>
  Object.fromEntries(Object.entries(entries).map(([k, [since, lastSeen]]) => [k, { since, lastSeen }]));

beforeEach(async () => {
  await AsyncStorage.clear();
  useMotionLogStore.setState({ hydrated: false, log: [] });
});

describe('motionLogStore', () => {
  it('records opened and closed episodes', () => {
    const s = useMotionLogStore.getState();
    s.record({}, map({ 'd1:1': [1000, 1000] }), 1000);
    expect(useMotionLogStore.getState().log).toHaveLength(1);
    expect(useMotionLogStore.getState().log[0]).toMatchObject({ cameraId: 'd1:1', end: null });

    s.record(map({ 'd1:1': [1000, 1500] }), {}, 2000);
    expect(useMotionLogStore.getState().log[0]!.end).toBe(1500);
  });

  it('does not churn state when nothing changed', () => {
    const s = useMotionLogStore.getState();
    s.record({}, map({ 'd1:1': [1000, 1000] }), 1000);
    const before = useMotionLogStore.getState().log;
    s.record(map({ 'd1:1': [1000, 1000] }), map({ 'd1:1': [1000, 1000] }), 1100);
    expect(useMotionLogStore.getState().log).toBe(before);
  });

  it('hydrates from storage, pruning stale events', async () => {
    const now = Date.now();
    await AsyncStorage.setItem(
      MOTIONLOG_KEY,
      wrap([
        { cameraId: 'd1:1', start: now - 1000, end: now - 500 },
        { cameraId: 'd1:2', start: now - 5 * 24 * 60 * 60 * 1000, end: now - 5 * 24 * 60 * 60 * 1000 }, // stale
      ]),
    );
    await useMotionLogStore.getState().hydrate();
    const { log, hydrated } = useMotionLogStore.getState();
    expect(hydrated).toBe(true);
    expect(log.map((e) => e.cameraId)).toEqual(['d1:1']);
  });

  it('clearAll empties the log and storage', async () => {
    useMotionLogStore.getState().record({}, map({ 'd1:1': [1, 1] }), 1);
    await useMotionLogStore.getState().clearAll();
    expect(useMotionLogStore.getState().log).toEqual([]);
    expect(await AsyncStorage.getItem(MOTIONLOG_KEY)).toBeNull();
  });

  it('clearCamera forgets one camera and keeps the rest', () => {
    const s = useMotionLogStore.getState();
    s.record({}, map({ 'd1:1': [1000, 1000], 'd1:2': [1000, 1000] }), 1000);
    expect(useMotionLogStore.getState().log).toHaveLength(2);

    s.clearCamera('d1:1');
    const log = useMotionLogStore.getState().log;
    expect(log).toHaveLength(1);
    expect(log[0]!.cameraId).toBe('d1:2');
  });

  it('clearCamera is a no-op (same reference) when the camera has no events', () => {
    const s = useMotionLogStore.getState();
    s.record({}, map({ 'd1:1': [1000, 1000] }), 1000);
    const before = useMotionLogStore.getState().log;
    s.clearCamera('d1:9');
    expect(useMotionLogStore.getState().log).toBe(before);
  });
});
