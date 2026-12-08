import {
  type DeviceHealth,
  healthLabel,
  healthSeverity,
  healthTone,
  initialHealth,
  sortByHealth,
  statusFromError,
  summarizeFleet,
} from '../health';
import type { DahuaDevice, RtspDevice } from '../types';

const h = (deviceId: string, status: DeviceHealth['status'], extra: Partial<DeviceHealth> = {}): DeviceHealth => ({
  deviceId,
  status,
  checkedAt: 1,
  ...extra,
});

describe('statusFromError', () => {
  it('maps success and each error code', () => {
    expect(statusFromError(null)).toBe('online');
    expect(statusFromError('auth')).toBe('auth');
    expect(statusFromError('insecure_auth')).toBe('insecure');
    expect(statusFromError('unreachable')).toBe('offline');
    expect(statusFromError('timeout')).toBe('offline');
    expect(statusFromError('http')).toBe('unknown');
    expect(statusFromError('not_dahua')).toBe('unknown');
  });
});

describe('labels, tones, severity', () => {
  it('has a label and tone for every status', () => {
    for (const s of ['online', 'auth', 'insecure', 'offline', 'unknown', 'untested', 'checking'] as const) {
      expect(healthLabel(s).length).toBeGreaterThan(0);
      expect(['ok', 'warn', 'bad', 'muted']).toContain(healthTone(s));
    }
  });

  it('orders offline as the worst and online as the best', () => {
    expect(healthSeverity('offline')).toBeLessThan(healthSeverity('auth'));
    expect(healthSeverity('auth')).toBeLessThan(healthSeverity('online'));
    expect(healthSeverity('untested')).toBeLessThan(healthSeverity('online'));
  });
});

describe('summarizeFleet', () => {
  it('counts each bucket and video loss', () => {
    const s = summarizeFleet([
      h('a', 'online', { videoLoss: [3] }),
      h('b', 'offline'),
      h('c', 'auth'),
      h('d', 'insecure'),
      h('e', 'unknown'),
      h('f', 'untested'),
      h('g', 'checking'),
      h('h', 'online', { videoLoss: [1, 2] }),
    ]);
    expect(s.total).toBe(8);
    expect(s.online).toBe(2);
    expect(s.offline).toBe(1);
    expect(s.attention).toBe(3); // auth + insecure + unknown
    expect(s.untested).toBe(1);
    expect(s.checking).toBe(1);
    expect(s.videoLoss).toBe(3);
    expect(s.hasProblems).toBe(true);
  });

  it('reports no problems when all are online or untested', () => {
    const s = summarizeFleet([h('a', 'online'), h('b', 'untested')]);
    expect(s.hasProblems).toBe(false);
  });

  it('handles an empty fleet', () => {
    const s = summarizeFleet([]);
    expect(s.total).toBe(0);
    expect(s.hasProblems).toBe(false);
  });
});

describe('initialHealth', () => {
  it('starts dahua as checking and rtsp as untested', () => {
    const nvr = { id: 'n', kind: 'dahua' } as DahuaDevice;
    const cam = { id: 'r', kind: 'rtsp' } as RtspDevice;
    expect(initialHealth(nvr).status).toBe('checking');
    expect(initialHealth(cam).status).toBe('untested');
    expect(initialHealth(nvr).checkedAt).toBe(0);
  });
});

describe('sortByHealth', () => {
  it('sorts worst-first, then by id', () => {
    const sorted = sortByHealth([h('z', 'online'), h('a', 'online'), h('b', 'offline'), h('c', 'auth')]);
    expect(sorted.map((x) => x.deviceId)).toEqual(['b', 'c', 'a', 'z']);
  });
});
