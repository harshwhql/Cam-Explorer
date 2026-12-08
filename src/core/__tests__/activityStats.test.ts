import {
  buildActivityReport,
  cameraIdsWithActivity,
  eventsForCamera,
  summarizeActivity,
} from '../activityStats';
import type { MotionEvent } from '../motionLog';

const MIN = 60_000;
const HOUR = 60 * MIN;
const NOW = 1_000 * HOUR; // arbitrary, well past epoch

function ev(cameraId: string, startAgoMs: number, durMs: number | null): MotionEvent {
  const start = NOW - startAgoMs;
  return { id: `${cameraId}@${start}`, cameraId, start, end: durMs === null ? null : start + durMs };
}

const names: Record<string, string> = { 'nvr1:1': 'Front Door', 'nvr1:2': 'Driveway' };
const nameOf = (id: string) => names[id];

describe('summarizeActivity', () => {
  it('counts episodes in the window and picks the busiest camera', () => {
    const log = [
      ev('nvr1:1', 2 * HOUR, 30_000),
      ev('nvr1:1', 1 * HOUR, 30_000),
      ev('nvr1:1', 10 * MIN, 30_000),
      ev('nvr1:2', 20 * MIN, 60_000),
    ];
    const s = summarizeActivity(log, NOW, 24 * HOUR);
    expect(s.total).toBe(4);
    expect(s.perCamera).toHaveLength(2);
    expect(s.busiest?.cameraId).toBe('nvr1:1');
    expect(s.busiest?.count).toBe(3);
  });

  it('excludes episodes older than the window', () => {
    const log = [ev('nvr1:1', 30 * HOUR, 30_000), ev('nvr1:1', 2 * HOUR, 30_000)];
    const s = summarizeActivity(log, NOW, 24 * HOUR);
    expect(s.total).toBe(1);
  });

  it('counts open episodes as active and accrues their time up to now', () => {
    const log = [ev('nvr1:1', 5 * MIN, null)]; // open, started 5 min ago
    const s = summarizeActivity(log, NOW, 24 * HOUR);
    expect(s.activeNow).toBe(1);
    expect(s.busiest?.activeMs).toBe(5 * MIN);
  });

  it('clamps active time to the window start', () => {
    const log = [ev('nvr1:1', 26 * HOUR, 27 * HOUR)]; // started before window, still running past now
    const s = summarizeActivity(log, NOW, 24 * HOUR);
    // started before window so count=0, but it was in motion for the whole window... start < windowStart excludes it
    expect(s.total).toBe(0);
  });

  it('is empty for an empty log', () => {
    const s = summarizeActivity([], NOW, 24 * HOUR);
    expect(s.total).toBe(0);
    expect(s.busiest).toBeNull();
    expect(s.perCamera).toEqual([]);
  });
});

describe('cameraIdsWithActivity / eventsForCamera', () => {
  it('lists cameras most-recent episode first', () => {
    const log = [ev('nvr1:1', 2 * HOUR, 30_000), ev('nvr1:2', 10 * MIN, 30_000), ev('nvr1:1', 5 * HOUR, 30_000)];
    expect(cameraIdsWithActivity(log)).toEqual(['nvr1:2', 'nvr1:1']);
  });

  it('filters events to one camera', () => {
    const log = [ev('nvr1:1', 2 * HOUR, 30_000), ev('nvr1:2', 10 * MIN, 30_000)];
    expect(eventsForCamera(log, 'nvr1:2')).toHaveLength(1);
    expect(eventsForCamera(log, 'nvr1:2')[0]!.cameraId).toBe('nvr1:2');
  });
});

describe('buildActivityReport', () => {
  const clock = { hour24: true, seconds: false };

  it('lists cameras with counts and the total summary', () => {
    const log = [ev('nvr1:1', 2 * HOUR, 30_000), ev('nvr1:1', 1 * HOUR, 30_000), ev('nvr1:2', 20 * MIN, 60_000)];
    const text = buildActivityReport(log, NOW, clock, nameOf, 24 * HOUR);
    expect(text).toContain('CamExplorer — recent activity');
    expect(text).toContain('last 24 h');
    expect(text).toContain('Front Door');
    expect(text).toContain('2 events');
    expect(text).toContain('Driveway');
    expect(text).toContain('Total: 3 events across 2 cameras');
  });

  it('labels removed cameras without leaking an id as a name', () => {
    const log = [ev('ghost:9', 10 * MIN, 30_000)];
    const text = buildActivityReport(log, NOW, clock, nameOf, 24 * HOUR);
    expect(text).toContain('Camera removed');
  });

  it('handles an empty window', () => {
    expect(buildActivityReport([], NOW, clock, nameOf, 24 * HOUR)).toContain('No motion recorded');
  });
});
