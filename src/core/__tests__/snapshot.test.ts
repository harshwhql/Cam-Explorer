import { sanitizeForFilename, snapshotFilename, snapshotTimestamp } from '../snapshot';

describe('sanitizeForFilename', () => {
  it('keeps letters and digits, collapses the rest', () => {
    expect(sanitizeForFilename('Front Door')).toBe('Front-Door');
    expect(sanitizeForFilename('  Back/Garden!! ')).toBe('Back-Garden');
    expect(sanitizeForFilename('***')).toBe('camera');
    expect(sanitizeForFilename('')).toBe('camera');
  });
  it('caps length', () => {
    expect(sanitizeForFilename('x'.repeat(100)).length).toBe(40);
  });
});

describe('snapshotTimestamp', () => {
  it('formats local time for filenames', () => {
    expect(snapshotTimestamp(new Date(2026, 0, 2, 9, 4, 5).getTime())).toBe('2026-01-02_09-04-05');
  });
});

describe('snapshotFilename', () => {
  it('builds a descriptive .jpg name', () => {
    const name = snapshotFilename('Home NVR', 'Front Door', new Date(2026, 0, 2, 15, 4, 5).getTime());
    expect(name).toBe('CamExplorer_Home-NVR_Front-Door_2026-01-02_15-04-05.jpg');
  });
});
