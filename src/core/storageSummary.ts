// A plain inventory of what the app keeps on this device — the concrete backing for the
// "local-only, no cloud" promise. Pure and deterministic; counts only, no values, nothing
// here touches the network or reads a password.

import type { PtzPreset } from './types';

export interface StoredDataSummary {
  /** Recorders / cameras added. */
  devices: number;
  /** Individual camera channels across those devices. */
  cameras: number;
  /** User-defined groups. */
  groups: number;
  /** Starred cameras. */
  favorites: number;
  /** Total PTZ preset labels kept on-device. */
  presetLabels: number;
  /** Cameras that have at least one preset label. */
  presetCameras: number;
  /** Logged motion episodes (camera id + timestamps only). */
  motionEvents: number;
  /** Whether a PIN is set. */
  pinSet: boolean;
}

export interface StoredDataInput {
  devices: number;
  cameras: number;
  groups: number;
  favorites: number;
  ptzPresets: Record<string, PtzPreset[]>;
  motionEvents: number;
  pinSet: boolean;
}

/** Roll the on-device data up into counts for the transparency screen. */
export function summarizeStoredData(input: StoredDataInput): StoredDataSummary {
  let presetLabels = 0;
  let presetCameras = 0;
  for (const list of Object.values(input.ptzPresets)) {
    if (list.length > 0) {
      presetCameras += 1;
      presetLabels += list.length;
    }
  }
  return {
    devices: Math.max(0, input.devices),
    cameras: Math.max(0, input.cameras),
    groups: Math.max(0, input.groups),
    favorites: Math.max(0, input.favorites),
    presetLabels,
    presetCameras,
    motionEvents: Math.max(0, input.motionEvents),
    pinSet: input.pinSet,
  };
}

/** True when the device holds nothing beyond, at most, the recorders themselves. */
export function hasPersonalData(s: StoredDataSummary): boolean {
  return s.groups + s.favorites + s.presetLabels + s.motionEvents > 0 || s.pinSet;
}
