// Build a plain-text device-health report for sharing/keeping. Deterministic and privacy-safe:
// it lists recorder names and LAN addresses (the user's own network) but never passwords. Pure.

import { type ClockOptions, formatClock } from './format';
import { type DeviceHealth, healthLabel, summarizeFleet } from './health';
import type { Device } from './types';

export interface HealthReportEntry {
  device: Device;
  health: DeviceHealth;
}

const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
function dateStamp(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function detailLine(device: Device, health: DeviceHealth): string {
  const parts: string[] = [healthLabel(health.status)];
  if (health.status === 'online') {
    if (health.detail) parts.push(health.detail);
    if (device.kind === 'dahua') parts.push(`${device.channels.length} ch`);
  } else if (health.detail) {
    parts.push(health.detail);
  }
  if (health.videoLoss && health.videoLoss.length > 0) {
    parts.push(`no signal on ${health.videoLoss.map((n) => `CH${n}`).join(', ')}`);
  }
  return parts.join(' · ');
}

export function buildHealthReport(entries: HealthReportEntry[], now: number, clock: ClockOptions): string {
  const header = `CamExplorer — device health\n${dateStamp(now)} ${formatClock(now, clock)}`;
  if (entries.length === 0) return `${header}\n\nNo devices configured.`;

  const lines = entries.map(({ device, health }) => {
    const where = device.kind === 'dahua' ? device.host : 'RTSP camera';
    return `${device.name}  (${where})\n  ${detailLine(device, health)}`;
  });

  const s = summarizeFleet(entries.map((e) => e.health));
  const summary =
    `Summary: ${s.online} online · ${s.attention} need attention · ${s.offline} offline` +
    (s.untested ? ` · ${s.untested} to test` : '') +
    (s.videoLoss ? `\nVideo loss: ${s.videoLoss} channel${s.videoLoss === 1 ? '' : 's'}` : '');

  return `${header}\n\n${lines.join('\n')}\n\n${summary}`;
}
