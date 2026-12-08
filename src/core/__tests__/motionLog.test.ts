import type { MotionMap } from '../motion';
import {
  lastMotionByCamera,
  pruneMotionLog,
  recentFirst,
  recentMotionCount,
  reduceMotionLog,
  sanitizeMotionLog,
  type MotionEvent,
} from '../motionLog';

const map = (entries: Record<string, [number, number]>): MotionMap =>
  Object.fromEntries(Object.entries(entries).map(([k, [since, lastSeen]]) => [k, { since, lastSeen }]));

describe('reduceMotionLog', () => {
  it('opens an episode on a new motion key', () => {
    const log = reduceMotionLog([], {}, map({ 'd1:1': [1000, 1000] }));
    expect(log).toEqual([{ id: 'd1:1@1000', cameraId: 'd1:1', start: 1000, end: null }]);
  });

  it('leaves an ongoing episode untouched (same object)', () => {
    const open = reduceMotionLog([], {}, map({ 'd1:1': [1000, 1000] }));
    const next = reduceMotionLog(open, map({ 'd1:1': [1000, 1000] }), map({ 'd1:1': [1000, 1500] }));
    expect(next).toBe(open); // no churn for React selectors
  });

  it('closes an episode when the key disappears, at its last-seen time', () => {
    const prev = map({ 'd1:1': [1000, 1500] });
    const open = [{ id: 'd1:1@1000', cameraId: 'd1:1', start: 1000, end: null }];
    const closed = reduceMotionLog(open, prev, {});
    expect(closed[0]!.end).toBe(1500);
  });

  it('tracks two cameras independently', () => {
    let log: MotionEvent[] = [];
    log = reduceMotionLog(log, {}, map({ 'd1:1': [1000, 1000] }));
    log = reduceMotionLog(log, map({ 'd1:1': [1000, 1000] }), map({ 'd1:1': [1000, 1200], 'd1:2': [1200, 1200] }));
    expect(log.map((e) => e.cameraId)).toEqual(['d1:1', 'd1:2']);
    log = reduceMotionLog(log, map({ 'd1:1': [1000, 1200], 'd1:2': [1200, 1200] }), map({ 'd1:2': [1200, 1400] }));
    expect(log.find((e) => e.cameraId === 'd1:1')!.end).toBe(1200);
    expect(log.find((e) => e.cameraId === 'd1:2')!.end).toBeNull();
  });

  it('starts a fresh episode after a camera stops then moves again', () => {
    let log: MotionEvent[] = [];
    log = reduceMotionLog(log, {}, map({ 'd1:1': [1000, 1000] }));
    log = reduceMotionLog(log, map({ 'd1:1': [1000, 1500] }), {}); // stop
    log = reduceMotionLog(log, {}, map({ 'd1:1': [9000, 9000] })); // move again (new since)
    expect(log).toHaveLength(2);
    expect(log[0]).toMatchObject({ start: 1000, end: 1500 });
    expect(log[1]).toMatchObject({ start: 9000, end: null });
  });

  it('caps the log to the most recent events', () => {
    let log: MotionEvent[] = [];
    let prev: MotionMap = {};
    for (let i = 0; i < 10; i++) {
      const next = map({ [`d1:${i}`]: [i, i] });
      log = reduceMotionLog(log, prev, next, 3);
      prev = next;
    }
    expect(log.length).toBeLessThanOrEqual(3);
    expect(log[log.length - 1]!.cameraId).toBe('d1:9');
  });
});

describe('helpers', () => {
  const log: MotionEvent[] = [
    { id: 'a', cameraId: 'd1:1', start: 1000, end: 2000 },
    { id: 'b', cameraId: 'd1:2', start: 5000, end: null },
  ];

  it('recentFirst sorts newest first without mutating', () => {
    const out = recentFirst(log);
    expect(out.map((e) => e.id)).toEqual(['b', 'a']);
    expect(log[0]!.id).toBe('a');
  });

  it('recentMotionCount counts episodes started inside the window', () => {
    expect(recentMotionCount(log, 6000, 2000)).toBe(1); // only "b" (start 5000)
    expect(recentMotionCount(log, 6000, 6000)).toBe(2);
  });

  it('pruneMotionLog drops events older than the cutoff', () => {
    const out = pruneMotionLog(log, 10_000, 6000); // cutoff 4000
    expect(out.map((e) => e.id)).toEqual(['b']);
  });

  it('pruneMotionLog returns the same array when nothing is dropped', () => {
    const out = pruneMotionLog(log, 6000, 100_000);
    expect(out).toBe(log);
  });

  it('lastMotionByCamera takes the latest seen time per camera (end, or start if open)', () => {
    const many: MotionEvent[] = [
      { id: 'a', cameraId: 'd1:1', start: 1000, end: 2000 },
      { id: 'b', cameraId: 'd1:1', start: 4000, end: 5000 }, // newer for d1:1
      { id: 'c', cameraId: 'd1:2', start: 9000, end: null }, // open → uses start
    ];
    expect(lastMotionByCamera(many)).toEqual({ 'd1:1': 5000, 'd1:2': 9000 });
  });
});

describe('sanitizeMotionLog', () => {
  it('keeps well-formed events and drops junk', () => {
    const out = sanitizeMotionLog([
      { cameraId: 'd1:1', start: 1000, end: 2000 },
      { cameraId: 'd1:2', start: 3000, end: null },
      { cameraId: '', start: 1 },
      { start: 1 },
      { cameraId: 'd1:3', start: 'x' },
      'nope',
    ]);
    expect(out).toHaveLength(2);
    expect(out[0]).toEqual({ id: 'd1:1@1000', cameraId: 'd1:1', start: 1000, end: 2000 });
    expect(out[1]!.end).toBeNull();
  });

  it('returns [] for non-arrays', () => {
    expect(sanitizeMotionLog(null)).toEqual([]);
  });
});
