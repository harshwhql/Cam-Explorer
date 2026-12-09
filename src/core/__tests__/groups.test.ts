import {
  addGroup,
  clampActiveGroup,
  favoriteCameras,
  GROUP_ID_RE,
  groupCameraCount,
  MAX_GROUP_NAME,
  removeGroup,
  renameGroup,
  sanitizeGroups,
  toggleCameraInGroup,
  visibleCameras,
} from '../groups';
import type { Camera, CameraGroup } from '../types';

const cam = (id: string, name = id): Camera => {
  const [deviceId, ch] = id.split(':');
  return { id, deviceId: deviceId!, deviceName: 'NVR', name, channel: Number(ch) };
};
const cameras = [cam('d1:1', 'Gate'), cam('d1:2', 'Door'), cam('d1:3', 'Yard')];

describe('sanitizeGroups', () => {
  it('drops malformed entries and keeps valid ones', () => {
    const out = sanitizeGroups([
      { id: 'g1', name: 'Perimeter', cameraIds: ['d1:1', 'd1:2', 'bad id', 'd1:1'] },
      { id: 'bad id', name: 'x', cameraIds: [] },
      42,
      { id: 'g1', name: 'dup', cameraIds: [] }, // duplicate id dropped
      { id: 'g2', cameraIds: ['d1:3'] },
    ]);
    expect(out).toHaveLength(2);
    expect(out[0]).toEqual({ id: 'g1', name: 'Perimeter', cameraIds: ['d1:1', 'd1:2'] });
    expect(out[1]!.name).toBe('Group'); // fallback when name missing
    expect(out[1]!.cameraIds).toEqual(['d1:3']);
  });

  it('returns [] for non-arrays', () => {
    expect(sanitizeGroups(null)).toEqual([]);
    expect(sanitizeGroups('nope')).toEqual([]);
  });

  it('clips long names', () => {
    const [g] = sanitizeGroups([{ id: 'g1', name: 'x'.repeat(100), cameraIds: [] }]);
    expect(g!.name.length).toBe(MAX_GROUP_NAME);
  });
});

describe('visibleCameras', () => {
  const groups: CameraGroup[] = [{ id: 'g1', name: 'Front', cameraIds: ['d1:3', 'd1:1'] }];

  it('returns all cameras when no active group', () => {
    expect(visibleCameras(cameras, groups, null)).toEqual(cameras);
  });

  it('returns all cameras when active group no longer exists', () => {
    expect(visibleCameras(cameras, groups, 'gone')).toEqual(cameras);
  });

  it('filters to group members, preserving the incoming (arranged) order', () => {
    const out = visibleCameras(cameras, groups, 'g1');
    expect(out.map((c) => c.id)).toEqual(['d1:1', 'd1:3']); // NOT the group's own order
  });

  it('ignores group members that no longer exist', () => {
    const g: CameraGroup[] = [{ id: 'g1', name: 'x', cameraIds: ['d1:1', 'd9:9'] }];
    expect(visibleCameras(cameras, g, 'g1').map((c) => c.id)).toEqual(['d1:1']);
  });
});

describe('favoriteCameras', () => {
  it('keeps only favourites, in the incoming order', () => {
    expect(favoriteCameras(cameras, ['d1:3', 'd1:1']).map((c) => c.id)).toEqual(['d1:1', 'd1:3']);
  });
  it('is empty when there are no favourites', () => {
    expect(favoriteCameras(cameras, [])).toEqual([]);
  });
  it('ignores favourite ids that no longer exist', () => {
    expect(favoriteCameras(cameras, ['d1:2', 'gone']).map((c) => c.id)).toEqual(['d1:2']);
  });
});

describe('group mutations', () => {
  it('adds, renames, removes and toggles members', () => {
    let groups = addGroup([], 'Perimeter');
    expect(groups).toHaveLength(1);
    expect(GROUP_ID_RE.test(groups[0]!.id)).toBe(true);
    const id = groups[0]!.id;

    groups = toggleCameraInGroup(groups, id, 'd1:1');
    groups = toggleCameraInGroup(groups, id, 'd1:2');
    expect(groups[0]!.cameraIds).toEqual(['d1:1', 'd1:2']);
    groups = toggleCameraInGroup(groups, id, 'd1:1'); // remove
    expect(groups[0]!.cameraIds).toEqual(['d1:2']);

    groups = renameGroup(groups, id, '  Outside  ');
    expect(groups[0]!.name).toBe('Outside');

    groups = removeGroup(groups, id);
    expect(groups).toEqual([]);
  });

  it('counts only cameras that still exist', () => {
    const g: CameraGroup = { id: 'g1', name: 'x', cameraIds: ['d1:1', 'd1:2', 'd9:9'] };
    expect(groupCameraCount(g, cameras)).toBe(2);
  });
});

describe('clampActiveGroup', () => {
  const groups: CameraGroup[] = [{ id: 'g1', name: 'x', cameraIds: [] }];
  it('keeps an existing id, nulls a missing one', () => {
    expect(clampActiveGroup(groups, 'g1')).toBe('g1');
    expect(clampActiveGroup(groups, 'gone')).toBeNull();
    expect(clampActiveGroup(groups, null)).toBeNull();
  });
});
