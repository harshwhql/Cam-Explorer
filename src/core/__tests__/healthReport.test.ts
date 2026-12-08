import { buildHealthReport, type HealthReportEntry } from '../healthReport';
import type { DeviceHealth } from '../health';
import type { DahuaDevice, RtspDevice } from '../types';

const nvr: DahuaDevice = {
  id: 'nvr1', kind: 'dahua', name: 'Home NVR', host: '192.168.1.108', rtspPort: 554, httpPort: 80,
  username: 'admin', transport: 'tcp', createdAt: 0,
  channels: [
    { number: 1, name: 'Gate', enabled: true },
    { number: 2, name: 'Yard', enabled: true },
    { number: 3, name: 'Shed', enabled: true },
  ],
};
const rtsp: RtspDevice = {
  id: 'rtsp1', kind: 'rtsp', name: 'Garage Cam', mainUrl: 'rtsp://192.168.1.50:554/s',
  username: 'v', transport: 'tcp', createdAt: 0,
};

const h = (deviceId: string, status: DeviceHealth['status'], extra: Partial<DeviceHealth> = {}): DeviceHealth => ({
  deviceId, status, checkedAt: 1, ...extra,
});

const NOW = new Date(2026, 0, 2, 14, 5, 0).getTime();
const clock = { hour24: true, seconds: false };

describe('buildHealthReport', () => {
  it('lists each device with its status and summarises the fleet', () => {
    const entries: HealthReportEntry[] = [
      { device: nvr, health: h('nvr1', 'online', { detail: 'DHI-NVR5216', videoLoss: [3] }) },
      { device: rtsp, health: h('rtsp1', 'untested') },
    ];
    const report = buildHealthReport(entries, NOW, clock);
    expect(report).toContain('CamExplorer — device health');
    expect(report).toContain('2026-01-02 14:05');
    expect(report).toContain('Home NVR  (192.168.1.108)');
    expect(report).toContain('Online · DHI-NVR5216 · 3 ch · no signal on CH3');
    expect(report).toContain('Garage Cam  (RTSP camera)');
    expect(report).toContain('Open to test');
    expect(report).toContain('Summary: 1 online · 0 need attention · 0 offline · 1 to test');
    expect(report).toContain('Video loss: 1 channel');
  });

  it('never includes a password or secret marker', () => {
    const report = buildHealthReport([{ device: nvr, health: h('nvr1', 'auth', { detail: 'Wrong username or password' }) }], NOW, clock);
    expect(report.toLowerCase()).not.toContain('admin');
    // The device username is not a password, but it also should not leak into a shareable report.
    expect(report).toContain('Sign-in failed · Wrong username or password');
  });

  it('handles an empty fleet', () => {
    expect(buildHealthReport([], NOW, clock)).toContain('No devices configured.');
  });
});
