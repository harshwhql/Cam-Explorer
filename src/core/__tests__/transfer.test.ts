import {
  TRANSFER_FORMAT,
  TRANSFER_VERSION,
  buildBundle,
  exportSetup,
  parseBundle,
  planImport,
  mergedSettings,
} from '../transfer';
import { DEFAULT_SETTINGS } from '../types';
import type { DahuaDevice, Device, RtspDevice, Settings } from '../types';

const nvr: DahuaDevice = {
  id: 'nvr1',
  kind: 'dahua',
  name: 'Home NVR',
  host: '192.168.1.108',
  rtspPort: 554,
  httpPort: 80,
  username: 'admin',
  transport: 'tcp',
  createdAt: 100,
  channels: [
    { number: 1, name: 'Gate', enabled: true },
    { number: 2, name: 'Yard', enabled: true },
  ],
};

const rtsp: RtspDevice = {
  id: 'rtsp1',
  kind: 'rtsp',
  name: 'Garage',
  mainUrl: 'rtsp://192.168.1.50:554/stream1',
  username: 'viewer',
  transport: 'udp',
  createdAt: 200,
};

const settings: Settings = {
  ...DEFAULT_SETTINGS,
  layout: 9,
  gridFill: 'cover',
  clock24h: false,
  fullscreenCycle: true,
  cycleIntervalSec: 20,
  pinLockApp: true,
  page: 3,
  groups: [{ id: 'g_aaaaaa', name: 'Outside', cameraIds: ['nvr1:1'] }],
  activeGroup: 'g_aaaaaa',
};

describe('transfer bundle', () => {
  it('round-trips devices and portable settings', () => {
    const text = exportSetup([nvr, rtsp], settings, 1700000000000);
    const res = parseBundle(text);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.exportedAt).toBe(1700000000000);
    expect(res.devices.map((d) => d.id)).toEqual(['nvr1', 'rtsp1']);
    expect(res.settings.layout).toBe(9);
    expect(res.settings.gridFill).toBe('cover');
    expect(res.settings.fullscreenCycle).toBe(true);
    expect(res.settings.cycleIntervalSec).toBe(20);
    expect(res.settings.groups).toEqual(settings.groups);
  });

  it('carries the format header', () => {
    const b = buildBundle([nvr], settings, 0);
    expect(b.format).toBe(TRANSFER_FORMAT);
    expect(b.version).toBe(TRANSFER_VERSION);
  });

  it('never exports security-sensitive settings', () => {
    const b = buildBundle([nvr], settings, 0);
    expect('pinLockApp' in b.settings).toBe(false);
    expect('page' in b.settings).toBe(false);
  });

  it('never exports passwords, even if present on the input object', () => {
    const laced = { ...nvr, password: 'hunter2', secret: 'x' } as unknown as Device;
    const text = exportSetup([laced], DEFAULT_SETTINGS, 0);
    expect(text).not.toContain('hunter2');
    expect(text.toLowerCase()).not.toContain('password');
  });

  it('strips credentials from exported rtsp urls', () => {
    const withCreds: RtspDevice = { ...rtsp, mainUrl: 'rtsp://u:p@192.168.1.50:554/s' };
    const text = exportSetup([withCreds], DEFAULT_SETTINGS, 0);
    expect(text).not.toContain('u:p@');
  });
});

describe('parseBundle validation', () => {
  it('rejects empty / non-string', () => {
    expect(parseBundle('').ok).toBe(false);
    expect(parseBundle(undefined).ok).toBe(false);
    expect(parseBundle(42).ok).toBe(false);
  });

  it('rejects invalid JSON', () => {
    expect(parseBundle('{not json').ok).toBe(false);
  });

  it('rejects a foreign format', () => {
    const r = parseBundle(JSON.stringify({ format: 'something.else', version: 1, devices: [nvr] }));
    expect(r.ok).toBe(false);
  });

  it('rejects an unsupported version', () => {
    const r = parseBundle(JSON.stringify({ format: TRANSFER_FORMAT, version: 99, devices: [nvr] }));
    expect(r.ok).toBe(false);
  });

  it('rejects a bundle with no valid devices', () => {
    const r = parseBundle(JSON.stringify({ format: TRANSFER_FORMAT, version: TRANSFER_VERSION, devices: [{ junk: 1 }] }));
    expect(r.ok).toBe(false);
  });

  it('fills defaults when settings are missing', () => {
    const r = parseBundle(JSON.stringify({ format: TRANSFER_FORMAT, version: TRANSFER_VERSION, devices: [nvr] }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.settings.layout).toBe(DEFAULT_SETTINGS.layout);
  });
});

describe('planImport', () => {
  it('classifies added vs overwritten by id', () => {
    const plan = planImport([nvr], [nvr, rtsp]);
    expect(plan.overwritten).toEqual(['nvr1']);
    expect(plan.added).toEqual(['rtsp1']);
    expect(plan.devices).toHaveLength(2);
  });

  it('treats everything as new against an empty install', () => {
    const plan = planImport([], [nvr, rtsp]);
    expect(plan.added).toEqual(['nvr1', 'rtsp1']);
    expect(plan.overwritten).toEqual([]);
  });
});

describe('mergedSettings', () => {
  it('overlays portable settings onto a base', () => {
    const res = parseBundle(exportSetup([nvr], settings, 0));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const merged = mergedSettings(res.settings);
    expect(merged.layout).toBe(9);
    expect(merged.gridFill).toBe('cover');
    // Non-portable security setting stays at the base default, not the exporter's value.
    expect(merged.pinLockApp).toBe(DEFAULT_SETTINGS.pinLockApp);
  });
});
