import { hasPersonalData, summarizeStoredData, type StoredDataInput } from '../storageSummary';
import type { PtzPreset } from '../types';

const base: StoredDataInput = {
  devices: 0,
  cameras: 0,
  groups: 0,
  favorites: 0,
  ptzPresets: {},
  motionEvents: 0,
  pinSet: false,
};

describe('summarizeStoredData', () => {
  it('passes through the simple counts', () => {
    const s = summarizeStoredData({ ...base, devices: 2, cameras: 9, groups: 3, favorites: 4, motionEvents: 120 });
    expect(s).toMatchObject({ devices: 2, cameras: 9, groups: 3, favorites: 4, motionEvents: 120, pinSet: false });
  });

  it('counts preset labels and the cameras that own them, ignoring empty lists', () => {
    const ptzPresets: Record<string, PtzPreset[]> = {
      'nvr1:1': [{ slot: 1, name: 'Gate' }, { slot: 2, name: 'Yard' }],
      'nvr1:2': [{ slot: 1, name: 'Door' }],
      'nvr1:3': [], // empty — should not count as a camera
    };
    const s = summarizeStoredData({ ...base, ptzPresets });
    expect(s.presetLabels).toBe(3);
    expect(s.presetCameras).toBe(2);
  });

  it('never reports negative counts', () => {
    const s = summarizeStoredData({ ...base, devices: -1, cameras: -5, motionEvents: -9 });
    expect(s.devices).toBe(0);
    expect(s.cameras).toBe(0);
    expect(s.motionEvents).toBe(0);
  });

  it('carries the pin flag through', () => {
    expect(summarizeStoredData({ ...base, pinSet: true }).pinSet).toBe(true);
  });
});

describe('hasPersonalData', () => {
  it('is false for a device with only recorders', () => {
    const s = summarizeStoredData({ ...base, devices: 1, cameras: 4 });
    expect(hasPersonalData(s)).toBe(false);
  });

  it('is true once there are groups, favourites, presets, motion history or a PIN', () => {
    expect(hasPersonalData(summarizeStoredData({ ...base, favorites: 1 }))).toBe(true);
    expect(hasPersonalData(summarizeStoredData({ ...base, groups: 1 }))).toBe(true);
    expect(hasPersonalData(summarizeStoredData({ ...base, motionEvents: 1 }))).toBe(true);
    expect(hasPersonalData(summarizeStoredData({ ...base, pinSet: true }))).toBe(true);
    expect(hasPersonalData(summarizeStoredData({ ...base, ptzPresets: { 'a:1': [{ slot: 1, name: 'x' }] } }))).toBe(true);
  });
});
