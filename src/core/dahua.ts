// CP Plus / Dahua HTTP API client (CGI). Used to auto-detect a recorder's model,
// channel count and channel names so the user doesn't have to type them (painful with a TV remote).
import { buildDigestAuthorization, offersBasicOnly, parseWwwAuthenticate, randomCnonce } from './digest';
import { formatHostPort, redact } from './rtsp';
import { formatRecorderTime, parseRecorderTime, type Recording } from './timeline';

export type DahuaErrorCode = 'auth' | 'insecure_auth' | 'unreachable' | 'timeout' | 'http' | 'not_dahua';

export class DahuaError extends Error {
  constructor(
    public readonly code: DahuaErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'DahuaError';
  }
}

export const PTZ_CODES = ['Up', 'Down', 'Left', 'Right', 'ZoomTele', 'ZoomWide'] as const;
export type PtzCode = (typeof PTZ_CODES)[number];

export interface PtzCaps {
  pan: boolean;
  tilt: boolean;
  zoom: boolean;
  presets: boolean;
}

export const NO_PTZ: PtzCaps = { pan: false, tilt: false, zoom: false, presets: false };

export const hasPtz = (c: PtzCaps) => c.pan || c.tilt || c.zoom;

const PAGE_SIZE = 100;
export const MAX_RECORDINGS = 2000;

/** `items[N].StartTime=…`, `.EndTime`, `.Flags[k]`, `.Events[k]` → recordings (bad items dropped). */
export function parseRecordingItems(text: string): Recording[] {
  const items = new Map<number, { start?: string; end?: string; flags: string[]; events: string[] }>();
  for (const [key, value] of Object.entries(parseKeyValue(text))) {
    const m = /^items\[(\d+)\]\.(StartTime|EndTime|Flags\[\d+\]|Events\[\d+\])$/.exec(key);
    if (!m) continue;
    const idx = Number(m[1]);
    const it = items.get(idx) ?? { flags: [], events: [] };
    if (m[2] === 'StartTime') it.start = value;
    else if (m[2] === 'EndTime') it.end = value;
    else if (m[2]!.startsWith('Flags')) it.flags.push(value);
    else it.events.push(value);
    items.set(idx, it);
  }
  const out: Recording[] = [];
  for (const [, it] of [...items.entries()].sort((a, b) => a[0] - b[0])) {
    const start = parseRecorderTime(it.start);
    const end = parseRecorderTime(it.end);
    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) continue;
    out.push({ start, end, event: it.flags.some((f) => /event|motion/i.test(f)), events: it.events });
  }
  return out;
}

function assertChannel(channel: number): void {
  if (!Number.isInteger(channel) || channel < 1 || channel > 256) throw new DahuaError('http', 'Invalid channel');
}

function assertPreset(preset: number): void {
  if (!Number.isInteger(preset) || preset < 1 || preset > 255) throw new DahuaError('http', 'Invalid preset');
}

/** Event codes that mean "something is moving on this channel". */
export const MOTION_CODES = ['VideoMotion', 'SmartMotionHuman', 'SmartMotionVehicle'] as const;

export interface DahuaClientOptions {
  host: string;
  port: number;
  username: string;
  password: string;
  scheme?: 'http' | 'https';
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  cnonce?: () => string;
}

export interface DahuaProbeResult {
  deviceType?: string;
  channelCount?: number;
  channelNames: string[];
  /** 1-based channels reporting video loss (nothing connected / camera offline). */
  videoLossChannels: number[];
}

export function parseKeyValue(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const idx = line.indexOf('=');
    if (idx <= 0) continue;
    out[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
  return out;
}

/** `channels[0]=2` lines → 1-based channel numbers [3]. */
export function parseEventChannels(text: string): number[] {
  const out = new Set<number>();
  for (const [key, value] of Object.entries(parseKeyValue(text))) {
    if (!/^channels\[\d+\]$/.test(key)) continue;
    const n = Number.parseInt(value, 10);
    if (Number.isInteger(n) && n >= 0 && n < 256) out.add(n + 1);
  }
  return [...out].sort((a, b) => a - b);
}

/** `table.ChannelTitle[0].Name=Gate` → names[0] = 'Gate' (index 0 = channel 1). */
export function parseChannelTitles(text: string): string[] {
  const names: string[] = [];
  for (const [key, value] of Object.entries(parseKeyValue(text))) {
    const m = /^table\.ChannelTitle\[(\d+)\]\.Name$/.exec(key);
    if (m) names[Number(m[1])] = value;
  }
  return Array.from(names, (n) => n ?? '');
}

function toInt(v: string | undefined): number | undefined {
  if (v === undefined) return undefined;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

export class DahuaClient {
  private readonly base: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly cnonce: () => string;
  private nc = 0;

  constructor(private readonly opts: DahuaClientOptions) {
    this.base = `${opts.scheme ?? 'http'}://${formatHostPort(opts.host, opts.port)}`;
    // Wrap `fetch` rather than storing it bare: calling `this.fetchImpl(...)` would otherwise invoke
    // the browser's fetch with the wrong `this` (the client), which throws "Illegal invocation" on
    // web. React Native's global fetch is unbound, so this is a no-op there.
    this.fetchImpl = opts.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
    this.timeoutMs = opts.timeoutMs ?? 6000;
    this.cnonce = opts.cnonce ?? randomCnonce;
  }

  private async fetchWithTimeout(url: string, headers: Record<string, string>): Promise<Response> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
    try {
      return await this.fetchImpl(url, { method: 'GET', headers, signal: ctrl.signal });
    } catch (e) {
      if (ctrl.signal.aborted) throw new DahuaError('timeout', 'Recorder did not respond in time');
      throw new DahuaError('unreachable', `Cannot reach recorder: ${redact(String((e as Error)?.message ?? e))}`);
    } finally {
      clearTimeout(timer);
    }
  }

  /** GET a CGI path as text. */
  async get(path: string): Promise<string> {
    return (await this.fetchAuthed(path)).text();
  }

  /** GET a CGI path as bytes (e.g. JPEG snapshots). */
  async getBytes(path: string): Promise<ArrayBuffer> {
    return (await this.fetchAuthed(path)).arrayBuffer();
  }

  /**
   * 1-based channels where `code` (e.g. VideoMotion) is active right now. Firmware answers
   * HTTP 400 "Error" both when nothing is active and when the code is unsupported → [].
   * Login failures still throw, so callers can stop polling (recorder lockout).
   */
  async activeEventChannels(code: string): Promise<number[]> {
    if (!/^[A-Za-z]{1,40}$/.test(code)) throw new DahuaError('http', 'Invalid event code');
    try {
      return parseEventChannels(await this.get(`/cgi-bin/eventManager.cgi?action=getEventIndexes&code=${code}`));
    } catch (e) {
      if (e instanceof DahuaError && (e.code === 'http' || e.code === 'not_dahua')) return [];
      throw e;
    }
  }

  /** Channels with motion now: classic motion detection plus smart (human/vehicle) motion. */
  async motionChannels(codes: readonly string[] = MOTION_CODES): Promise<number[]> {
    const all = new Set<number>();
    for (const code of codes) for (const ch of await this.activeEventChannels(code)) all.add(ch);
    return [...all].sort((a, b) => a - b);
  }

  /** Does this channel's camera support pan/tilt/zoom? (false on any error — never throws for that) */
  async ptzCaps(channel: number): Promise<PtzCaps> {
    assertChannel(channel);
    try {
      const kv = parseKeyValue(await this.get(`/cgi-bin/ptz.cgi?action=getCurrentProtocolCaps&channel=${channel}`));
      const yes = (k: string) => /^true$/i.test(kv[`caps.${k}`] ?? '');
      // Dahua spells "Tilt" as "Tile" in this API.
      return { pan: yes('Pan'), tilt: yes('Tile') || yes('Tilt'), zoom: yes('Zoom'), presets: yes('Preset') };
    } catch (e) {
      if (e instanceof DahuaError && (e.code === 'auth' || e.code === 'insecure_auth')) throw e;
      return NO_PTZ;
    }
  }

  /** Start or stop a continuous PTZ move (speed 1–8). */
  async ptzMove(channel: number, action: 'start' | 'stop', code: PtzCode, speed = 4): Promise<void> {
    assertChannel(channel);
    if (!PTZ_CODES.includes(code)) throw new DahuaError('http', 'Invalid PTZ command');
    const s = Math.min(8, Math.max(1, Math.round(speed)));
    await this.get(`/cgi-bin/ptz.cgi?action=${action}&channel=${channel}&code=${code}&arg1=0&arg2=${s}&arg3=0`);
  }

  /** Move to a saved preset position (1–255). */
  async ptzPreset(channel: number, preset: number): Promise<void> {
    assertChannel(channel);
    assertPreset(preset);
    await this.get(`/cgi-bin/ptz.cgi?action=start&channel=${channel}&code=GotoPreset&arg1=0&arg2=${preset}&arg3=0`);
  }

  /** Save the camera's current position into a preset slot (1–255). */
  async ptzSetPreset(channel: number, preset: number): Promise<void> {
    assertChannel(channel);
    assertPreset(preset);
    await this.get(`/cgi-bin/ptz.cgi?action=start&channel=${channel}&code=SetPreset&arg1=0&arg2=${preset}&arg3=0`);
  }

  /** Erase a preset slot on the recorder (1–255). */
  async ptzClearPreset(channel: number, preset: number): Promise<void> {
    assertChannel(channel);
    assertPreset(preset);
    await this.get(`/cgi-bin/ptz.cgi?action=start&channel=${channel}&code=ClearPreset&arg1=0&arg2=${preset}&arg3=0`);
  }

  /**
   * Recordings of a channel between two local times (the recorder's mediaFileFind API:
   * create → findFile → findNextFile… → close → destroy). Capped at MAX_RECORDINGS.
   */
  async findRecordings(channel: number, from: number, to: number): Promise<Recording[]> {
    assertChannel(channel);
    if (!(to > from)) return [];
    const created = parseKeyValue(await this.get('/cgi-bin/mediaFileFind.cgi?action=factory.create'));
    const object = created.result;
    if (!object || !/^\d+$/.test(object)) throw new DahuaError('http', 'Recorder search is not available');
    const q = (t: number) => encodeURIComponent(formatRecorderTime(t));
    const out: Recording[] = [];
    try {
      const ok = await this.get(
        `/cgi-bin/mediaFileFind.cgi?action=findFile&object=${object}&condition.Channel=${channel}` +
          `&condition.StartTime=${q(from)}&condition.EndTime=${q(to)}&condition.Types[0]=dav`,
      ).catch((e: unknown) => {
        // No recordings in range: firmware answers 400 "Error".
        if (e instanceof DahuaError && e.code === 'http') return '';
        throw e;
      });
      if (!ok) return [];
      while (out.length < MAX_RECORDINGS) {
        const page = parseRecordingItems(
          await this.get(`/cgi-bin/mediaFileFind.cgi?action=findNextFile&object=${object}&count=${PAGE_SIZE}`),
        );
        out.push(...page);
        if (page.length < PAGE_SIZE) break;
      }
    } finally {
      await this.get(`/cgi-bin/mediaFileFind.cgi?action=close&object=${object}`).catch(() => undefined);
      await this.get(`/cgi-bin/mediaFileFind.cgi?action=destroy&object=${object}`).catch(() => undefined);
    }
    return out.slice(0, MAX_RECORDINGS);
  }

  /** Current JPEG frame of a channel (1-based) — no video decoder needed to show it. */
  async snapshot(channel: number): Promise<ArrayBuffer> {
    if (!Number.isInteger(channel) || channel < 1 || channel > 256) throw new DahuaError('http', 'Invalid channel');
    return this.getBytes(`/cgi-bin/snapshot.cgi?channel=${channel}`);
  }

  /**
   * GET answering a fresh Digest challenge once. Never retries a failed login, and never
   * reuses nonces (a stale-nonce failure could count towards the recorder's lockout).
   */
  private async fetchAuthed(path: string): Promise<Response> {
    const url = this.base + path;
    let res = await this.fetchWithTimeout(url, {});
    if (res.status === 401) {
      const header = res.headers.get('www-authenticate');
      const challenge = parseWwwAuthenticate(header);
      if (!challenge) {
        if (offersBasicOnly(header) && (this.opts.scheme ?? 'http') === 'http') {
          throw new DahuaError(
            'insecure_auth',
            'Recorder only offers Basic login over plain HTTP. Refusing to send the password unencrypted.',
          );
        }
        throw new DahuaError('not_dahua', 'Unsupported login method');
      }
      this.nc += 1;
      const authorization = buildDigestAuthorization({
        username: this.opts.username,
        password: this.opts.password,
        method: 'GET',
        uri: path,
        challenge,
        cnonce: this.cnonce(),
        nc: this.nc,
      });
      res = await this.fetchWithTimeout(url, { Authorization: authorization });
      if (res.status === 401) throw new DahuaError('auth', 'Wrong username or password');
    }
    if (res.status === 404) throw new DahuaError('not_dahua', 'This device does not look like a CP Plus/Dahua recorder');
    if (!res.ok) throw new DahuaError('http', `Recorder returned HTTP ${res.status}`);
    return res;
  }

  /**
   * Detect model + channels. Login failures abort immediately (CP Plus locks the account
   * after a handful of bad attempts); other failures degrade gracefully.
   */
  async probe(): Promise<DahuaProbeResult> {
    const type = parseKeyValue(await this.get('/cgi-bin/magicBox.cgi?action=getDeviceType'));
    const deviceType = type.type;

    const optional = async (path: string): Promise<string | undefined> => {
      try {
        return await this.get(path);
      } catch (e) {
        if (e instanceof DahuaError && (e.code === 'auth' || e.code === 'insecure_auth')) throw e;
        return undefined;
      }
    };

    const remoteTxt = await optional('/cgi-bin/magicBox.cgi?action=getProductDefinition&name=MaxRemoteInputChannels');
    const remote = toInt(remoteTxt ? parseKeyValue(remoteTxt)['table.MaxRemoteInputChannels'] : undefined);
    const collectTxt = await optional('/cgi-bin/devVideoInput.cgi?action=getCollect');
    const local = toInt(collectTxt ? parseKeyValue(collectTxt).result : undefined);
    const titlesTxt = await optional('/cgi-bin/configManager.cgi?action=getConfig&name=ChannelTitle');
    const channelNames = titlesTxt ? parseChannelTitles(titlesTxt) : [];

    // Channels with no camera (or a dead one) raise a VideoLoss event; those get hidden by default.
    const lossTxt = await optional('/cgi-bin/eventManager.cgi?action=getEventIndexes&code=VideoLoss');
    const videoLossChannels = lossTxt ? parseEventChannels(lossTxt) : [];

    const total = (local ?? 0) + (remote ?? 0);
    const channelCount = total > 0 ? total : channelNames.length > 0 ? channelNames.length : undefined;
    return { deviceType, channelCount, channelNames, videoLossChannels };
  }
}
