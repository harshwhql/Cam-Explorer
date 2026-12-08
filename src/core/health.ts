// Pure health model for the device/fleet overview. Maps a probe outcome (success or a
// DahuaError code) to a small, display-ready status, and summarises a fleet. No I/O here — the
// hook performs the (lightweight, login-safe) probe and feeds results through these functions.

import type { DahuaErrorCode } from './dahua';
import type { Device } from './types';

export type HealthStatus =
  | 'online' // reachable and the login worked
  | 'auth' // wrong username/password
  | 'insecure' // recorder only offers Basic over plain HTTP; we refuse to send the password
  | 'offline' // unreachable or timed out
  | 'unknown' // unexpected HTTP / not a recognised recorder
  | 'untested' // RTSP device: no passive HTTP health check, open to test manually
  | 'checking'; // probe in flight

export interface DeviceHealth {
  deviceId: string;
  status: HealthStatus;
  /** Short human-readable detail (never contains secrets). */
  detail?: string;
  /** When this result was produced (ms epoch), or 0 if never checked. */
  checkedAt: number;
  /** 1-based channels reporting video loss (camera unplugged / dead), when known. */
  videoLoss?: number[];
  /** Channels the recorder reports, when known. */
  channelCount?: number;
}

/** Map a DahuaError code (or null for success) to a health status. */
export function statusFromError(code: DahuaErrorCode | null): HealthStatus {
  switch (code) {
    case null:
      return 'online';
    case 'auth':
      return 'auth';
    case 'insecure_auth':
      return 'insecure';
    case 'unreachable':
    case 'timeout':
      return 'offline';
    default:
      return 'unknown';
  }
}

const LABELS: Record<HealthStatus, string> = {
  online: 'Online',
  auth: 'Sign-in failed',
  insecure: 'Insecure login refused',
  offline: 'Offline',
  unknown: 'Unexpected response',
  untested: 'Open to test',
  checking: 'Checking…',
};

export function healthLabel(status: HealthStatus): string {
  return LABELS[status];
}

/** Semantic tone for the UI to colour a status dot. */
export type HealthTone = 'ok' | 'warn' | 'bad' | 'muted';

const TONES: Record<HealthStatus, HealthTone> = {
  online: 'ok',
  auth: 'warn',
  insecure: 'warn',
  offline: 'bad',
  unknown: 'warn',
  untested: 'muted',
  checking: 'muted',
};

export function healthTone(status: HealthStatus): HealthTone {
  return TONES[status];
}

// Worst-first ordering so the overview surfaces problems at the top.
const SEVERITY: Record<HealthStatus, number> = {
  offline: 0,
  auth: 1,
  insecure: 2,
  unknown: 3,
  checking: 4,
  untested: 5,
  online: 6,
};

export function healthSeverity(status: HealthStatus): number {
  return SEVERITY[status];
}

export interface FleetSummary {
  total: number;
  online: number;
  offline: number;
  /** auth + insecure + unknown — needs a human to look. */
  attention: number;
  untested: number;
  checking: number;
  /** Total channels across the fleet reporting video loss. */
  videoLoss: number;
  /** True when at least one device needs attention or is offline. */
  hasProblems: boolean;
}

export function summarizeFleet(items: DeviceHealth[]): FleetSummary {
  let online = 0;
  let offline = 0;
  let attention = 0;
  let untested = 0;
  let checking = 0;
  let videoLoss = 0;
  for (const h of items) {
    switch (h.status) {
      case 'online':
        online += 1;
        break;
      case 'offline':
        offline += 1;
        break;
      case 'auth':
      case 'insecure':
      case 'unknown':
        attention += 1;
        break;
      case 'untested':
        untested += 1;
        break;
      case 'checking':
        checking += 1;
        break;
    }
    videoLoss += h.videoLoss?.length ?? 0;
  }
  return {
    total: items.length,
    online,
    offline,
    attention,
    untested,
    checking,
    videoLoss,
    hasProblems: offline > 0 || attention > 0,
  };
}

/** Initial (never-checked) health for a device: RTSP is 'untested', Dahua starts 'checking'. */
export function initialHealth(device: Device): DeviceHealth {
  return {
    deviceId: device.id,
    status: device.kind === 'rtsp' ? 'untested' : 'checking',
    checkedAt: 0,
  };
}

/** Sort a list of healths worst-first, stable by deviceId within equal severity. */
export function sortByHealth<T extends { status: HealthStatus; deviceId: string }>(items: T[]): T[] {
  return [...items].sort(
    (a, b) => healthSeverity(a.status) - healthSeverity(b.status) || a.deviceId.localeCompare(b.deviceId),
  );
}
