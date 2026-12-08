// Backup & transfer: move a CamExplorer setup (recorders + display preferences) between
// devices as plain text, so a new TV can be configured without redoing everything by hand.
//
// PRIVACY: a bundle NEVER contains passwords. Device records in the store are already
// password-free (recorder passwords live only in the OS secure store, RTSP URLs are stripped
// of credentials on save), and `buildBundle` re-sanitises through `sanitizeDevice`, which only
// copies known, non-secret fields. The import side sanitises again, so a hand-edited or hostile
// bundle can never smuggle a credential, an unknown field, or a malformed device into storage.

import { sanitizeDevices, sanitizeSettings } from './schema';
import { DEFAULT_SETTINGS } from './types';
import type { Device, Settings } from './types';

export const TRANSFER_FORMAT = 'camexplorer.setup';
export const TRANSFER_VERSION = 1;

/**
 * Settings carried in a transfer bundle. Runtime-only state (`page`) and anything tied to this
 * install's security (`pinLockApp` — the PIN itself never leaves the secure store) are omitted,
 * so importing a bundle can never lock a user out of their own TV.
 */
export const PORTABLE_SETTING_KEYS = [
  'layout',
  'gridQuality',
  'fullscreenQuality',
  'gridFill',
  'showLabels',
  'clock24h',
  'showSeconds',
  'tourEnabled',
  'tourIntervalSec',
  'fullscreenCycle',
  'cycleIntervalSec',
  'stallTimeoutSec',
  'motionAware',
  'motionPopup',
  'motionHistory',
  'cameraOrder',
  'favorites',
  'groups',
  'activeGroup',
] as const satisfies readonly (keyof Settings)[];

export type PortableSettings = Pick<Settings, (typeof PORTABLE_SETTING_KEYS)[number]>;

export interface SetupBundle {
  format: typeof TRANSFER_FORMAT;
  version: number;
  /** When the bundle was created (ms epoch), for display only. */
  exportedAt: number;
  devices: Device[];
  settings: PortableSettings;
}

function portableSettings(settings: Settings): PortableSettings {
  const out = {} as PortableSettings;
  for (const key of PORTABLE_SETTING_KEYS) {
    // Index through unknown to copy a heterogeneous whitelist without `any`.
    (out as Record<string, unknown>)[key] = settings[key];
  }
  return out;
}

/** Build a password-free bundle from the current devices and settings. */
export function buildBundle(devices: Device[], settings: Settings, now = Date.now()): SetupBundle {
  return {
    format: TRANSFER_FORMAT,
    version: TRANSFER_VERSION,
    exportedAt: now,
    devices: sanitizeDevices(devices),
    settings: portableSettings(sanitizeSettings(settings)),
  };
}

/** Encode a bundle as pretty JSON text suitable for copy/paste or a file. */
export function encodeBundle(bundle: SetupBundle): string {
  return JSON.stringify(bundle, null, 2);
}

export function exportSetup(devices: Device[], settings: Settings, now = Date.now()): string {
  return encodeBundle(buildBundle(devices, settings, now));
}

export type ParseResult =
  | { ok: true; devices: Device[]; settings: PortableSettings; exportedAt: number }
  | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Parse and fully sanitise pasted bundle text. Returns the clean devices and the portable
 * settings subset (unknown/secret fields dropped), or a human-readable error. Never throws.
 */
export function parseBundle(text: unknown): ParseResult {
  if (typeof text !== 'string' || text.trim() === '') return { ok: false, error: 'Paste a backup first.' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That does not look like a CamExplorer backup (invalid text).' };
  }
  if (!isObj(parsed) || parsed.format !== TRANSFER_FORMAT) {
    return { ok: false, error: 'That does not look like a CamExplorer backup.' };
  }
  if (parsed.version !== TRANSFER_VERSION) {
    return { ok: false, error: `Unsupported backup version (${String(parsed.version)}).` };
  }
  const devices = sanitizeDevices(parsed.devices);
  if (devices.length === 0) return { ok: false, error: 'The backup has no valid recorders.' };

  // Run the raw settings through the full sanitiser (fills defaults, clamps ranges), then keep
  // only the portable keys so import can never touch runtime/security-sensitive settings.
  const full = sanitizeSettings(isObj(parsed.settings) ? parsed.settings : {});
  const settings = {} as PortableSettings;
  for (const key of PORTABLE_SETTING_KEYS) {
    (settings as Record<string, unknown>)[key] = full[key];
  }
  const exportedAt = typeof parsed.exportedAt === 'number' && Number.isFinite(parsed.exportedAt) ? parsed.exportedAt : 0;
  return { ok: true, devices, settings, exportedAt };
}

export interface ImportPlan {
  /** Devices to add or overwrite, in bundle order. */
  devices: Device[];
  /** Ids present in the bundle but not yet on this device. */
  added: string[];
  /** Ids present in both (will be overwritten on a merge). */
  overwritten: string[];
}

/**
 * Work out what importing `incoming` would do against the `existing` devices, matching by id.
 * Pure — the caller performs the actual saves (and must set passwords afresh, since bundles
 * carry none).
 */
export function planImport(existing: Device[], incoming: Device[]): ImportPlan {
  const have = new Set(existing.map((d) => d.id));
  const added: string[] = [];
  const overwritten: string[] = [];
  for (const d of incoming) (have.has(d.id) ? overwritten : added).push(d.id);
  return { devices: incoming, added, overwritten };
}

/** The portable settings merged onto a base (defaults by default), for applying an import. */
export function mergedSettings(incoming: PortableSettings, base: Settings = DEFAULT_SETTINGS): Settings {
  return sanitizeSettings({ ...base, ...incoming });
}
