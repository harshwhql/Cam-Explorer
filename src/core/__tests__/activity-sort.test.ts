import { sortByActivity } from '../arrange';
import type { MotionMap } from '../motion';
import type { Camera } from '../types';

const cam = (id: string): Camera => {
  const [deviceId, ch] = id.split(':');
  return { id, deviceId: deviceId!, deviceName: 'NVR', name: id, channel: Number(ch) };
};
const cams = ['nvr1:1', 'nvr1:2', 'nvr1:3', 'nvr1:4'].map(cam);

describe('sortByActivity', () => {
  it('returns the list unchanged when nothing is moving', () => {
    expect(sortByActivity(cams, {}).map((c) => c.id)).toEqual(['nvr1:1', 'nvr1:2', 'nvr1:3', 'nvr1:4']);
  });

  it('floats cameras with motion to the top, newest episode first', () => {
    const motion: MotionMap = {
      'nvr1:3': { since: 2000, lastSeen: 2500 },
      'nvr1:1': { since: 1000, lastSeen: 1500 },
    };
    expect(sortByActivity(cams, motion).map((c) => c.id)).toEqual(['nvr1:3', 'nvr1:1', 'nvr1:2', 'nvr1:4']);
  });

  it('keeps idle cameras in their incoming order', () => {
    const motion: MotionMap = { 'nvr1:4': { since: 5000, lastSeen: 5000 } };
    expect(sortByActivity(cams, motion).map((c) => c.id)).toEqual(['nvr1:4', 'nvr1:1', 'nvr1:2', 'nvr1:3']);
  });

  it('does not mutate its input', () => {
    const input = [...cams];
    sortByActivity(input, { 'nvr1:2': { since: 1, lastSeen: 1 } });
    expect(input.map((c) => c.id)).toEqual(['nvr1:1', 'nvr1:2', 'nvr1:3', 'nvr1:4']);
  });
});
