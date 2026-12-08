// Live health of every configured recorder, for the fleet overview. Probes each Dahua device
// with a SINGLE lightweight getDeviceType request (one Digest login attempt, never retried), so
// checking status can't trip a recorder's wrong-password lockout. RTSP devices have no HTTP API,
// so they're reported as 'untested' (open to test from the device editor).
import { useCallback, useEffect, useMemo, useState } from 'react';

import { DahuaClient, DahuaError, parseEventChannels, parseKeyValue } from '@/core/dahua';
import {
  type DeviceHealth,
  type FleetSummary,
  initialHealth,
  sortByHealth,
  statusFromError,
  summarizeFleet,
} from '@/core/health';
import type { Device } from '@/core/types';
import { loadPassword } from '@/storage/secrets';
import { useAppStore } from '@/storage/store';

const PROBE_TIMEOUT_MS = 5000;

async function probe(device: Device): Promise<DeviceHealth> {
  const now = Date.now();
  if (device.kind !== 'dahua') return { deviceId: device.id, status: 'untested', checkedAt: now };

  let password = '';
  try {
    password = await loadPassword(device.id);
  } catch {
    // Keystore unavailable — treat as a sign-in problem rather than probing with a blank password.
    return { deviceId: device.id, status: 'auth', detail: 'Saved password is unavailable', checkedAt: now };
  }

  const client = new DahuaClient({
    host: device.host,
    port: device.httpPort,
    username: device.username,
    password,
    timeoutMs: PROBE_TIMEOUT_MS,
  });

  try {
    const type = parseKeyValue(await client.get('/cgi-bin/magicBox.cgi?action=getDeviceType')).type;
    // Reachable + authenticated. One more best-effort read for video-loss channels.
    let videoLoss: number[] | undefined;
    try {
      videoLoss = parseEventChannels(await client.get('/cgi-bin/eventManager.cgi?action=getEventIndexes&code=VideoLoss'));
    } catch {
      videoLoss = undefined;
    }
    return {
      deviceId: device.id,
      status: 'online',
      detail: type?.trim() || undefined,
      videoLoss,
      channelCount: device.channels.length,
      checkedAt: Date.now(),
    };
  } catch (e) {
    const code = e instanceof DahuaError ? e.code : null;
    const status = statusFromError(code ?? 'unreachable');
    // For offline we show only the status; the underlying network exception adds noise and can
    // leak platform internals. auth/insecure/unknown carry a curated, user-friendly DahuaError.
    const detail = status === 'offline' ? undefined : e instanceof DahuaError ? e.message : undefined;
    return { deviceId: device.id, status, detail, checkedAt: Date.now() };
  }
}

export interface DeviceHealthApi {
  /** Health keyed by device id. */
  byId: Record<string, DeviceHealth>;
  /** Devices paired with health, worst-first. */
  list: { device: Device; health: DeviceHealth }[];
  summary: FleetSummary;
  refreshing: boolean;
  /** Re-probe every device (one login attempt each). */
  refresh: () => void;
  checkedAt: number;
}

export function useDeviceHealth(): DeviceHealthApi {
  const devices = useAppStore((s) => s.devices);
  const hydrated = useAppStore((s) => s.hydrated);
  const [byId, setById] = useState<Record<string, DeviceHealth>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [checkedAt, setCheckedAt] = useState(0);
  const [nonce, setNonce] = useState(0);

  // Re-probe when the set of devices (or their connection details) changes, or on manual refresh.
  const signature = useMemo(
    () =>
      devices
        .map((d) => (d.kind === 'dahua' ? `${d.id}@${d.host}:${d.httpPort}/${d.username}` : `${d.id}#rtsp`))
        .join('|'),
    [devices],
  );

  useEffect(() => {
    if (!hydrated) return;
    // Read the latest devices from the store (the effect re-runs whenever `signature` changes, which
    // tracks exactly the device fields we probe) — avoids a ref write during render.
    const current = useAppStore.getState().devices;
    let cancelled = false;

    // Until a probe resolves, the `list` memo falls back to initialHealth per device (Dahua
    // 'checking' / RTSP 'untested'), so there is no need to seed state synchronously here.
    void (async () => {
      setRefreshing(true);
      const results = await Promise.all(current.map(probe));
      if (cancelled) return;
      setById((prev) => {
        const next = { ...prev };
        for (const r of results) next[r.deviceId] = r;
        return next;
      });
      setRefreshing(false);
      setCheckedAt(Date.now());
    })();

    return () => {
      cancelled = true;
    };
  }, [hydrated, signature, nonce]);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  const list = useMemo(() => {
    const withHealth = devices.map((device) => ({
      device,
      health: byId[device.id] ?? initialHealth(device),
    }));
    const order = sortByHealth(withHealth.map((w) => w.health));
    const rank = new Map(order.map((h, i) => [h.deviceId, i] as const));
    return [...withHealth].sort((a, b) => (rank.get(a.device.id) ?? 0) - (rank.get(b.device.id) ?? 0));
  }, [devices, byId]);

  const summary = useMemo(() => summarizeFleet(list.map((l) => l.health)), [list]);

  return { byId, list, summary, refreshing, refresh, checkedAt };
}
