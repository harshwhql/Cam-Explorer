import { rankCameras, type CameraRef } from '../search';
import type { Camera } from '../types';

const cam = (id: string, name: string, deviceName = 'Home NVR'): Camera => {
  const [deviceId, ch] = id.split(':');
  return { id, deviceId: deviceId!, deviceName, name, channel: Number(ch) };
};

const refs: CameraRef[] = [
  { number: 1, camera: cam('d1:1', 'Front Door') },
  { number: 2, camera: cam('d1:2', 'Back Garden', 'Garage NVR') },
  { number: 3, camera: cam('d1:3', 'Driveway') },
  { number: 12, camera: cam('d1:12', 'Garage Side') },
];

describe('rankCameras', () => {
  it('returns the list unchanged for an empty query', () => {
    expect(rankCameras(refs, '')).toEqual(refs);
    expect(rankCameras(refs, '   ')).toEqual(refs);
  });

  it('matches by name, case-insensitive', () => {
    const out = rankCameras(refs, 'front');
    expect(out).toHaveLength(1);
    expect(out[0]!.camera.name).toBe('Front Door');
  });

  it('ranks a name prefix above a mid-word / device match', () => {
    const out = rankCameras(refs, 'gar');
    // "Back Garden" has a word-start "Garden"; "Garage Side" starts with "Gar";
    // "Back Garden" is also on "Garage NVR" (device). Garage Side (name prefix) wins.
    expect(out[0]!.camera.name).toBe('Garage Side');
    expect(out.map((r) => r.camera.name)).toContain('Back Garden');
  });

  it('matches the exact grid number best', () => {
    const out = rankCameras(refs, '12');
    expect(out[0]!.number).toBe(12);
  });

  it('a single digit matches its number and any name containing it', () => {
    const out = rankCameras(refs, '1');
    expect(out.map((r) => r.number)).toContain(1);
    expect(out.map((r) => r.number)).toContain(12); // "12" starts with "1"
  });

  it('drops non-matches', () => {
    expect(rankCameras(refs, 'zzzzz')).toEqual([]);
  });

  it('is stable: ties break by grid number ascending', () => {
    const many: CameraRef[] = [
      { number: 5, camera: cam('d1:5', 'Camera') },
      { number: 2, camera: cam('d1:2', 'Camera') },
      { number: 9, camera: cam('d1:9', 'Camera') },
    ];
    expect(rankCameras(many, 'camera').map((r) => r.number)).toEqual([2, 5, 9]);
  });
});
