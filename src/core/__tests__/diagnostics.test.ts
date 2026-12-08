import {
  clockDrift,
  driftSeverity,
  formatBytes,
  formatDrift,
  parseFirmware,
  parseRecorderClock,
  parseSerial,
  parseStorage,
  storagePercent,
} from '../diagnostics';

describe('parseRecorderClock', () => {
  it('parses getCurrentTime', () => {
    const ms = parseRecorderClock('result=2026-01-02 15:04:05');
    expect(ms).toBe(new Date(2026, 0, 2, 15, 4, 5).getTime());
  });
  it('returns NaN for junk', () => {
    expect(Number.isNaN(parseRecorderClock('nope'))).toBe(true);
  });
});

describe('parseSerial / parseFirmware', () => {
  it('reads a serial number', () => {
    expect(parseSerial('sn=ABC123XYZ')).toBe('ABC123XYZ');
    expect(parseSerial('other=1')).toBeUndefined();
  });
  it('reads firmware with and without build date', () => {
    expect(parseFirmware('version=V2.800.0')).toBe('V2.800.0');
    expect(parseFirmware('version=V2.800.0\nBuildDate=2023-05-01')).toBe('V2.800.0 (2023-05-01)');
    expect(parseFirmware('nothing=1')).toBeUndefined();
  });
});

describe('parseStorage', () => {
  it('sums capacity and usage across partitions', () => {
    const text = [
      'list.info[0].Detail[0].TotalBytes=1000000000000',
      'list.info[0].Detail[0].UsedBytes=400000000000',
      'list.info[1].Detail[0].TotalBytes=1000000000000',
      'list.info[1].Detail[0].UsedBytes=600000000000',
    ].join('\n');
    const s = parseStorage(text);
    expect(s).toEqual({ totalBytes: 2000000000000, usedBytes: 1000000000000 });
    expect(storagePercent(s!)).toBe(50);
  });

  it('returns null when nothing parses', () => {
    expect(parseStorage('garbage=1')).toBeNull();
    expect(parseStorage('')).toBeNull();
  });

  it('clamps used to total', () => {
    const s = parseStorage('a.Detail[0].TotalBytes=100\na.Detail[0].UsedBytes=999');
    expect(s).toEqual({ totalBytes: 100, usedBytes: 100 });
  });
});

describe('formatBytes', () => {
  it('formats sizes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1500)).toBe('1.5 KB');
    expect(formatBytes(1_500_000_000)).toBe('1.4 GB');
    expect(formatBytes(2_000_000_000_000)).toBe('1.8 TB');
    expect(formatBytes(-5)).toBe('0 B');
  });
});

describe('clock drift', () => {
  it('computes signed drift and severity', () => {
    expect(clockDrift(2000, 1000)).toBe(1000);
    expect(driftSeverity(0)).toBe('ok');
    expect(driftSeverity(59_000)).toBe('ok');
    expect(driftSeverity(120_000)).toBe('warn');
    expect(driftSeverity(600_000)).toBe('bad');
    expect(driftSeverity(-600_000)).toBe('bad');
  });

  it('describes drift in words', () => {
    expect(formatDrift(0)).toBe('in sync');
    expect(formatDrift(12_000)).toBe('12s ahead');
    expect(formatDrift(-180_000)).toBe('3m behind');
    expect(formatDrift(7_200_000)).toBe('2h ahead');
  });
});
