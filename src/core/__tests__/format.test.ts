import { formatAgoShort, formatClock, formatDuration, formatRelative } from '../format';

// A fixed local time: 2024-06-15 14:05:09 local.
const at = (h: number, m: number, s = 0, day = 15) => new Date(2024, 5, day, h, m, s).getTime();

describe('formatClock', () => {
  it('formats 24-hour time', () => {
    expect(formatClock(at(14, 5), { hour24: true, seconds: false })).toBe('14:05');
    expect(formatClock(at(14, 5, 9), { hour24: true, seconds: true })).toBe('14:05:09');
    expect(formatClock(at(9, 3), { hour24: true, seconds: false })).toBe('09:03');
  });

  it('formats 12-hour time with AM/PM', () => {
    expect(formatClock(at(14, 5), { hour24: false, seconds: false })).toBe('2:05 PM');
    expect(formatClock(at(0, 7), { hour24: false, seconds: false })).toBe('12:07 AM');
    expect(formatClock(at(12, 0), { hour24: false, seconds: false })).toBe('12:00 PM');
    expect(formatClock(at(9, 3, 4), { hour24: false, seconds: true })).toBe('9:03:04 AM');
  });
});

describe('formatRelative', () => {
  const clock = { hour24: true, seconds: false };
  const now = at(14, 5, 30);

  it('says "now" for very recent and future times', () => {
    expect(formatRelative(now - 5000, now, clock)).toBe('now');
    expect(formatRelative(now + 5000, now, clock)).toBe('now');
  });

  it('counts minutes and hours', () => {
    expect(formatRelative(now - 3 * 60_000, now, clock)).toBe('3m ago');
    expect(formatRelative(now - 2 * 3_600_000, now, clock)).toBe('2h ago');
  });

  it('shows the clock time earlier the same day', () => {
    expect(formatRelative(at(1, 0), now, clock)).toBe('01:00');
  });

  it('labels yesterday', () => {
    expect(formatRelative(at(22, 0, 0, 14), now, clock)).toBe('Yesterday 22:00');
  });

  it('shows a date for older times', () => {
    expect(formatRelative(at(10, 0, 0, 10), now, clock)).toBe('10 Jun 10:00');
  });
});

describe('formatDuration', () => {
  it('formats seconds, minutes and hours', () => {
    expect(formatDuration(4000)).toBe('4s');
    expect(formatDuration(130_000)).toBe('2m 10s');
    expect(formatDuration(120_000)).toBe('2m');
    expect(formatDuration(3_780_000)).toBe('1h 3m');
    expect(formatDuration(3_600_000)).toBe('1h');
  });
});

describe('formatAgoShort', () => {
  const now = 10_000_000_000;
  it('gives compact ages', () => {
    expect(formatAgoShort(now - 10_000, now)).toBe('now'); // < 45s
    expect(formatAgoShort(now - 3 * 60_000, now)).toBe('3m');
    expect(formatAgoShort(now - 59 * 60_000, now)).toBe('59m');
    expect(formatAgoShort(now - 2 * 3_600_000, now)).toBe('2h');
  });
  it('returns empty for the future or older than the cap', () => {
    expect(formatAgoShort(now + 5000, now)).toBe('');
    expect(formatAgoShort(now - 25 * 3_600_000, now)).toBe('');
    expect(formatAgoShort(now - 2 * 3_600_000, now, 60 * 60_000)).toBe(''); // older than 1 h cap
  });
});
