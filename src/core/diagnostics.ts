// Pure parsing + maths for the per-recorder diagnostics screen. All functions are deterministic
// and tolerant of missing/garbled fields (recorders vary a lot by firmware) so the screen can
// show whatever is available without ever throwing. No I/O here — the hook does the GETs.

import { parseKeyValue } from './dahua';
import { parseRecorderTime } from './timeline';

/** `result=2024-01-02 15:04:05` (global.cgi getCurrentTime) → epoch ms, or NaN. */
export function parseRecorderClock(text: string): number {
  return parseRecorderTime(parseKeyValue(text).result);
}

/** `sn=ABC123` (magicBox getSerialNo) → serial, or undefined. */
export function parseSerial(text: string): string | undefined {
  return parseKeyValue(text).sn?.trim() || undefined;
}

/** `version=V1.0.0` / `BuildDate=2023-05-01` (magicBox getSoftwareVersion) → "V1.0.0 (2023-05-01)". */
export function parseFirmware(text: string): string | undefined {
  const kv = parseKeyValue(text);
  const version = (kv.version || kv['version.Version'])?.trim();
  if (!version) return undefined;
  const build = (kv.BuildDate || kv.buildDate)?.trim();
  return build ? `${version} (${build})` : version;
}

export interface StorageInfo {
  totalBytes: number;
  usedBytes: number;
}

/**
 * Sum capacity/usage across all partitions reported by storageDevice.cgi getDeviceAllInfo:
 * `list.info[0].Detail[0].TotalBytes=…`, `.UsedBytes=…`. Returns null when nothing parses.
 */
export function parseStorage(text: string): StorageInfo | null {
  let totalBytes = 0;
  let usedBytes = 0;
  let seen = false;
  for (const [key, value] of Object.entries(parseKeyValue(text))) {
    const m = /\.Detail\[\d+\]\.(TotalBytes|UsedBytes)$/.exec(key);
    if (!m) continue;
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) continue;
    seen = true;
    if (m[1] === 'TotalBytes') totalBytes += n;
    else usedBytes += n;
  }
  if (!seen || totalBytes <= 0) return null;
  // Guard against firmware that omits per-partition used but fills a rolled-up figure elsewhere.
  return { totalBytes, usedBytes: Math.min(usedBytes, totalBytes) };
}

export function storagePercent(info: StorageInfo): number {
  if (info.totalBytes <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((info.usedBytes / info.totalBytes) * 100)));
}

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

/** Human-readable byte size, e.g. 1500000000 → "1.4 GB". */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  const i = Math.min(UNITS.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  const value = n / 1024 ** i;
  const digits = value >= 100 || i === 0 ? 0 : 1;
  return `${value.toFixed(digits)} ${UNITS[i]}`;
}

export type DriftSeverity = 'ok' | 'warn' | 'bad';

/** Recorder clock minus device clock, in ms (positive = recorder ahead). */
export function clockDrift(recorderMs: number, deviceMs: number): number {
  return recorderMs - deviceMs;
}

export function driftSeverity(driftMs: number): DriftSeverity {
  const abs = Math.abs(driftMs);
  if (abs < 60_000) return 'ok';
  if (abs < 300_000) return 'warn';
  return 'bad';
}

/** Human description of clock drift, e.g. "12s ahead", "3m behind", "in sync". */
export function formatDrift(driftMs: number): string {
  const abs = Math.abs(driftMs);
  if (abs < 2000) return 'in sync';
  const secs = Math.round(abs / 1000);
  const unit = secs < 90 ? `${secs}s` : secs < 5400 ? `${Math.round(secs / 60)}m` : `${Math.round(secs / 3600)}h`;
  return `${unit} ${driftMs > 0 ? 'ahead' : 'behind'}`;
}
