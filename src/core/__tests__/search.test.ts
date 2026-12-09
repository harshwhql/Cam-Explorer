import { filterCameras, rankCameras, suggestedOrder, type CameraRef } from '../search';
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

describe('filterCameras', () => {
  const cams = refs.map((r) => r.camera);

  it('returns the list unchanged for an empty query, preserving order', () => {
    expect(filterCameras(cams, '')).toEqual(cams);
    expect(filterCameras(cams, '  ')).toEqual(cams);
  });

  it('keeps cameras matching name or recorder, in original order', () => {
    const out = filterCameras(cams, 'gar');
    // "Back Garden" (name), "Garage NVR" device, and "Garage Side" (name) — order preserved.
    expect(out.map((c) => c.name)).toEqual(['Back Garden', 'Garage Side']);
  });

  it('matches the recorder name too', () => {
    expect(filterCameras(cams, 'garage nvr').map((c) => c.name)).toEqual(['Back Garden']);
  });

  it('is empty when nothing matches', () => {
    expect(filterCameras(cams, 'zzz')).toEqual([]);
  });
});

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

describe('suggestedOrder', () => {
  it('puts recently-active cameras first, then favourites, then grid order', () => {
    const { order, recentCount } = suggestedOrder(refs, ['d1:3'], ['d1:12']);
    expect(order.map((r) => r.camera.id)).toEqual(['d1:3', 'd1:12', 'd1:1', 'd1:2']);
    expect(recentCount).toBe(1);
  });

  it('keeps recentIds order (most recent first) and de-duplicates', () => {
    const { order, recentCount } = suggestedOrder(refs, ['d1:12', 'd1:1', 'd1:12'], ['d1:1']);
    expect(order.map((r) => r.camera.id)).toEqual(['d1:12', 'd1:1', 'd1:2', 'd1:3']);
    expect(recentCount).toBe(2);
  });

  it('ignores ids that are not in the camera list', () => {
    const { order, recentCount } = suggestedOrder(refs, ['ghost:9'], []);
    expect(order).toHaveLength(refs.length);
    expect(recentCount).toBe(0);
    expect(order.map((r) => r.camera.id)).toEqual(['d1:1', 'd1:2', 'd1:3', 'd1:12']);
  });

  it('preserves each camera grid number after reordering', () => {
    const { order } = suggestedOrder(refs, ['d1:12'], []);
    expect(order[0]!.number).toBe(12);
    expect(order[0]!.camera.id).toBe('d1:12');
  });

  it('with no recents or favourites returns grid order unchanged', () => {
    const { order, recentCount } = suggestedOrder(refs, [], []);
    expect(order).toEqual(refs);
    expect(recentCount).toBe(0);
  });
});
