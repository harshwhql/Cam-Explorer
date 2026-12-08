// Rich, one-shot diagnostics for a single recorder. The FIRST request (getDeviceType) performs
// the one Digest login; if it fails we stop immediately (never a second attempt — recorder
// lockout safety). Every later read is best-effort and guarded, so a recorder that answers some
// CGIs but not others still shows whatever it could give.
import { useCallback, useEffect, useMemo, useState } from 'react';

import { DahuaClient, DahuaError, parseEventChannels, parseKeyValue } from '@/core/dahua';
import {
  type StorageInfo,
  clockDrift,
  parseFirmware,
  parseRecorderClock,
  parseSerial,
  parseStorage,
} from '@/core/diagnostics';
import { type HealthStatus, statusFromError } from '@/core/health';
import type { Device } from '@/core/types';
import { loadPassword } from '@/storage/secrets';
import { useAppStore } from '@/storage/store';

const TIMEOUT_MS = 6000;

export interface RecorderDiagnostics {
  status: HealthStatus;
  detail?: string;
  model?: string;
  serial?: string;
  firmware?: string;
  recorderTime?: number;
  deviceTime?: number;
  drift?: number;
  storage?: StorageInfo | null;
  videoLoss: number[];
  checkedAt: number;
}

const EMPTY: RecorderDiagnostics = { status: 'checking', videoLoss: [], checkedAt: 0 };

async function run(device: Device): Promise<RecorderDiagnostics> {
  if (device.kind !== 'dahua') {
    return { status: 'untested', videoLoss: [], checkedAt: Date.now() };
  }
  let password = '';
  try {
    password = await loadPassword(device.id);
  } catch {
    return { status: 'auth', detail: 'Saved password is unavailable', videoLoss: [], checkedAt: Date.now() };
  }
  const client = new DahuaClient({
    host: device.host,
    port: device.httpPort,
    username: device.username,
    password,
    timeoutMs: TIMEOUT_MS,
  });

  // The one authenticated call. A failure here aborts (no retry, no further logins).
  let model: string | undefined;
  try {
    model = parseKeyValue(await client.get('/cgi-bin/magicBox.cgi?action=getDeviceType')).type?.trim() || undefined;
  } catch (e) {
    const code = e instanceof DahuaError ? e.code : null;
    const status = statusFromError(code ?? 'unreachable');
    const detail = status === 'offline' ? undefined : e instanceof DahuaError ? e.message : undefined;
    return { status, detail, videoLoss: [], checkedAt: Date.now() };
  }

  // Login is proven good; everything below is optional and never throws.
  const optional = async (path: string): Promise<string | undefined> => {
    try {
      return await client.get(path);
    } catch {
      return undefined;
    }
  };

  const serialTxt = await optional('/cgi-bin/magicBox.cgi?action=getSerialNo');
  const firmwareTxt = await optional('/cgi-bin/magicBox.cgi?action=getSoftwareVersion');
  const timeTxt = await optional('/cgi-bin/global.cgi?action=getCurrentTime');
  const deviceTime = Date.now();
  const storageTxt = await optional('/cgi-bin/storageDevice.cgi?action=getDeviceAllInfo');
  const lossTxt = await optional('/cgi-bin/eventManager.cgi?action=getEventIndexes&code=VideoLoss');

  const recorderTime = timeTxt ? parseRecorderClock(timeTxt) : Number.NaN;
  const hasTime = Number.isFinite(recorderTime);

  return {
    status: 'online',
    model,
    serial: serialTxt ? parseSerial(serialTxt) : undefined,
    firmware: firmwareTxt ? parseFirmware(firmwareTxt) : undefined,
    recorderTime: hasTime ? recorderTime : undefined,
    deviceTime: hasTime ? deviceTime : undefined,
    drift: hasTime ? clockDrift(recorderTime, deviceTime) : undefined,
    storage: storageTxt ? parseStorage(storageTxt) : undefined,
    videoLoss: lossTxt ? parseEventChannels(lossTxt) : [],
    checkedAt: Date.now(),
  };
}

export interface DiagnosticsApi {
  device: Device | undefined;
  data: RecorderDiagnostics;
  loading: boolean;
  refresh: () => void;
}

export function useDeviceDiagnostics(deviceId: string | undefined): DiagnosticsApi {
  const devices = useAppStore((s) => s.devices);
  const hydrated = useAppStore((s) => s.hydrated);
  const device = useMemo(() => devices.find((d) => d.id === deviceId), [devices, deviceId]);
  const [data, setData] = useState<RecorderDiagnostics>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [nonce, setNonce] = useState(0);

  const signature =
    device?.kind === 'dahua' ? `${device.id}@${device.host}:${device.httpPort}/${device.username}` : (device?.id ?? '');

  useEffect(() => {
    if (!hydrated || !device) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      const result = await run(device);
      if (cancelled) return;
      setData(result);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
    // `signature` captures the device fields the probe depends on; nonce forces a manual refresh.
  }, [hydrated, signature, nonce, device]);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  return { device, data, loading, refresh };
}
