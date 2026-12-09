import { MAX_PRESETS, addPreset, nextFreeSlot, presetsFor, removePreset, renamePreset, setPresetsFor } from '../presets';
import type { PtzPreset } from '../types';

const p = (slot: number, name = `Preset ${slot}`): PtzPreset => ({ slot, name });

describe('nextFreeSlot', () => {
  it('returns 1 for an empty list', () => {
    expect(nextFreeSlot([])).toBe(1);
  });
  it('fills the lowest gap', () => {
    expect(nextFreeSlot([p(1), p(3)])).toBe(2);
    expect(nextFreeSlot([p(1), p(2), p(3)])).toBe(4);
  });
});

describe('addPreset', () => {
  it('adds with the next slot and keeps the list sorted', () => {
    const r = addPreset([p(2)], 'Gate');
    expect(r).not.toBeNull();
    expect(r!.preset).toEqual({ slot: 1, name: 'Gate' });
    expect(r!.list.map((x) => x.slot)).toEqual([1, 2]);
  });
  it('falls back to "Preset N" when no name is given', () => {
    expect(addPreset([], '   ')!.preset).toEqual({ slot: 1, name: 'Preset 1' });
    expect(addPreset([], undefined)!.preset.name).toBe('Preset 1');
  });
  it('refuses once the camera is full', () => {
    const full = Array.from({ length: MAX_PRESETS }, (_, i) => p(i + 1));
    expect(addPreset(full, 'x')).toBeNull();
  });
  it('does not mutate the input list', () => {
    const list = [p(1)];
    addPreset(list, 'y');
    expect(list).toHaveLength(1);
  });
});

describe('removePreset / renamePreset', () => {
  it('removes a slot and returns the same ref when nothing matches', () => {
    expect(removePreset([p(1), p(2)], 1).map((x) => x.slot)).toEqual([2]);
    const list = [p(1)];
    expect(removePreset(list, 9)).toBe(list);
  });
  it('renames a slot, ignoring empty names and no-ops', () => {
    expect(renamePreset([p(1, 'Old')], 1, 'New')[0]!.name).toBe('New');
    const list = [p(1, 'Keep')];
    expect(renamePreset(list, 1, '   ')).toBe(list);
    expect(renamePreset(list, 1, 'Keep')).toBe(list);
  });
});

describe('presetsFor / setPresetsFor', () => {
  it('reads an empty list for an unknown camera', () => {
    expect(presetsFor({}, 'nvr1:1')).toEqual([]);
  });
  it('replaces a camera list immutably', () => {
    const map: Record<string, PtzPreset[]> = { 'nvr1:1': [p(1)] };
    const next = setPresetsFor(map, 'nvr1:2', [p(1)]);
    expect(next['nvr1:2']).toHaveLength(1);
    expect(map['nvr1:2']).toBeUndefined();
  });
  it('drops the key when the list becomes empty', () => {
    const map = { 'nvr1:1': [p(1)] };
    const next = setPresetsFor(map, 'nvr1:1', []);
    expect('nvr1:1' in next).toBe(false);
  });
});
