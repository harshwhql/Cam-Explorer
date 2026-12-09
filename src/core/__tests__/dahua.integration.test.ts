/**
 * @jest-environment node
 *
 * Runs the real DahuaClient against an in-process fake CP Plus recorder that
 * implements HTTP Digest auth exactly like the firmware does.
 */
import { createHash, randomBytes } from 'crypto';
import { createServer, request, type IncomingMessage, type Server, type ServerResponse } from 'http';
import type { AddressInfo } from 'net';

import { DahuaClient, DahuaError, parseChannelTitles, parseEventChannels, parseKeyValue } from '../dahua';


/**
 * The RN jest preset replaces global fetch with a mock, so give the client a tiny real
 * fetch over node:http (supports headers, status, text() and AbortSignal).
 */
const realFetch = ((input: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) =>
  new Promise((resolve, reject) => {
    const req = request(input, { method: 'GET', headers: init?.headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        const status = res.statusCode ?? 0;
        resolve({
          status,
          ok: status >= 200 && status < 300,
          arrayBuffer: async () => Uint8Array.from(Buffer.concat(chunks)).buffer,
          headers: { get: (k: string) => (res.headers[k.toLowerCase()] as string | undefined) ?? null },
          text: async () => body,
        });
      });
    });
    req.on('error', reject);
    init?.signal?.addEventListener('abort', () => req.destroy(new Error('aborted')));
    req.end();
  })) as unknown as typeof fetch;

const md5 = (s: string) => createHash('md5').update(s).digest('hex');
const USER = 'admin';
const PASS = 'Cp@Plus#2026:x';
const REALM = 'Login to EXAMPLE0000000';

interface FakeOptions {
  basicOnly?: boolean;
  hang?: boolean;
  missingTitles?: boolean;
}

function startFakeNvr(opts: FakeOptions = {}) {
  const nonces = new Set<string>();
  let mediaPages = 0;
  const log: { url: string; auth?: string }[] = [];
  const routes: Record<string, string> = {
    '/cgi-bin/magicBox.cgi?action=getDeviceType': 'type=CP-UVR-0801E1-CS\r\n',
    '/cgi-bin/magicBox.cgi?action=getProductDefinition&name=MaxRemoteInputChannels': 'table.MaxRemoteInputChannels=2\r\n',
    '/cgi-bin/devVideoInput.cgi?action=getCollect': 'result=8\r\n',
    '/cgi-bin/eventManager.cgi?action=getEventIndexes&code=VideoLoss': 'channels[0]=2\r\nchannels[1]=3\r\n',
    '/cgi-bin/configManager.cgi?action=getConfig&name=ChannelTitle':
      'table.ChannelTitle[0].Name=Main Gate\r\ntable.ChannelTitle[1].Name=Parking\r\ntable.ChannelTitle[2].Name=\r\n',
  };
  if (opts.missingTitles) delete routes['/cgi-bin/configManager.cgi?action=getConfig&name=ChannelTitle'];

  const verify = (req: IncomingMessage): boolean => {
    const h = req.headers.authorization;
    if (!h?.startsWith('Digest ')) return false;
    const p: Record<string, string> = {};
    for (const m of h.slice(7).matchAll(/(\w+)=(?:"((?:[^"\\]|\\.)*)"|([^,\s]+))/g)) p[m[1]!] = m[2] ?? m[3] ?? '';
    if (!nonces.has(p.nonce!) || p.uri !== req.url || p.username !== USER) return false;
    const ha1 = md5(`${USER}:${REALM}:${PASS}`);
    const ha2 = md5(`GET:${p.uri}`);
    return p.response === md5(`${ha1}:${p.nonce}:${p.nc}:${p.cnonce}:auth:${ha2}`);
  };

  const server: Server = createServer((req: IncomingMessage, res: ServerResponse) => {
    log.push({ url: req.url ?? '', auth: req.headers.authorization });
    if (opts.hang) return; // never answer
    if (opts.basicOnly) {
      res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="NVR"' }).end();
      return;
    }
    if (!verify(req)) {
      const nonce = randomBytes(8).toString('hex');
      nonces.add(nonce);
      res
        .writeHead(401, { 'WWW-Authenticate': `Digest realm="${REALM}", qop="auth", nonce="${nonce}", opaque="5ccc069c"` })
        .end('Error');
      return;
    }
    const body = routes[req.url ?? ''];
    if (req.url?.startsWith('/cgi-bin/mediaFileFind.cgi?')) {
      const u = new URL(req.url, 'http://x');
      const action = u.searchParams.get('action');
      if (action === 'factory.create') return void res.writeHead(200).end('result=4711\r\n');
      if (action === 'findFile') {
        const ch = u.searchParams.get('condition.Channel');
        return void (ch === '1' ? res.writeHead(200).end('OK\r\n') : res.writeHead(400).end('Error\r\n'));
      }
      if (action === 'findNextFile') {
        mediaPages += 1;
        if (mediaPages > 1) return void res.writeHead(200).end('found=0\r\n');
        return void res.writeHead(200).end(
          'found=2\r\nitems[0].StartTime=2026-11-09 10:00:00\r\nitems[0].EndTime=2026-11-09 11:00:00\r\n' +
            'items[1].StartTime=2026-11-09 11:00:00\r\nitems[1].EndTime=2026-11-09 11:05:00\r\nitems[1].Flags[0]=Event\r\n' +
            'items[1].Events[0]=VideoMotion\r\n',
        );
      }
      return void res.writeHead(200).end('OK\r\n'); // close / destroy
    }
    if (req.url?.startsWith('/cgi-bin/ptz.cgi?')) {
      const ch = new URL(req.url, 'http://x').searchParams.get('channel');
      if (ch !== '1') return void res.writeHead(400).end('Error\r\nBad Request!\r\n');
      if (req.url.includes('getCurrentProtocolCaps')) {
        return void res.writeHead(200).end('caps.Pan=true\r\ncaps.Tile=true\r\ncaps.Zoom=false\r\n');
      }
      return void res.writeHead(200).end('OK\r\n');
    }
    if (req.url === '/cgi-bin/eventManager.cgi?action=getEventIndexes&code=VideoMotion') {
      res.writeHead(200, { 'Content-Type': 'text/plain' }).end('channels[0]=1\r\nchannels[1]=3\r\n');
      return;
    }
    if (req.url === '/cgi-bin/eventManager.cgi?action=getEventIndexes&code=SmartMotionHuman') {
      res.writeHead(200, { 'Content-Type': 'text/plain' }).end('channels[0]=1\r\n');
      return;
    }
    if (req.url?.startsWith('/cgi-bin/eventManager.cgi?action=getEventIndexes&code=') && body === undefined) {
      res.writeHead(400).end('Error\r\nBad Request!\r\n'); // nothing active / unsupported
      return;
    }
    if (req.url?.startsWith('/cgi-bin/snapshot.cgi?channel=')) {
      res.writeHead(200, { 'Content-Type': 'image/jpeg' }).end(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]));
      return;
    }
    if (body === undefined) res.writeHead(404).end('Error\r\nBad Request!\r\n');
    else res.writeHead(200, { 'Content-Type': 'text/plain' }).end(body);
  });

  return new Promise<{ port: number; log: typeof log; close: () => Promise<void> }>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolve({
        port,
        log,
        close: () =>
          new Promise<void>((r) => {
            server.closeAllConnections?.();
            server.close(() => r());
          }),
      });
    });
  });
}

describe('DahuaClient against a fake CP Plus recorder', () => {
  it('detects model, channel count (analog + IP) and channel names', async () => {
    const nvr = await startFakeNvr();
    try {
      const client = new DahuaClient({ host: '127.0.0.1', port: nvr.port, username: USER, password: PASS, fetchImpl: realFetch });
      const res = await client.probe();
      expect(res).toEqual({
        deviceType: 'CP-UVR-0801E1-CS',
        channelCount: 10,
        channelNames: ['Main Gate', 'Parking', ''],
        videoLossChannels: [3, 4],
      });
      // The password itself must never appear on the wire.
      expect(nvr.log.every((r) => !(r.auth ?? '').includes(PASS))).toBe(true);
    } finally {
      await nvr.close();
    }
  });

  it('wrong password: fails fast with exactly one login attempt (no lockout)', async () => {
    const nvr = await startFakeNvr();
    try {
      const client = new DahuaClient({ host: '127.0.0.1', port: nvr.port, username: USER, password: 'wrong', fetchImpl: realFetch });
      await expect(client.probe()).rejects.toMatchObject({ code: 'auth' });
      const attempts = nvr.log.filter((r) => r.auth?.startsWith('Digest'));
      expect(attempts).toHaveLength(1);
    } finally {
      await nvr.close();
    }
  });

  it('refuses to send a password over Basic auth on plain HTTP', async () => {
    const nvr = await startFakeNvr({ basicOnly: true });
    try {
      const client = new DahuaClient({ host: '127.0.0.1', port: nvr.port, username: USER, password: PASS, fetchImpl: realFetch });
      await expect(client.probe()).rejects.toMatchObject({ code: 'insecure_auth' });
      expect(nvr.log.some((r) => r.auth)).toBe(false);
    } finally {
      await nvr.close();
    }
  });

  it('still succeeds when optional endpoints are missing', async () => {
    const nvr = await startFakeNvr({ missingTitles: true });
    try {
      const client = new DahuaClient({ host: '127.0.0.1', port: nvr.port, username: USER, password: PASS, fetchImpl: realFetch });
      const res = await client.probe();
      expect(res.channelCount).toBe(10);
      expect(res.channelNames).toEqual([]);
    } finally {
      await nvr.close();
    }
  });

  it('times out on a recorder that never answers', async () => {
    const nvr = await startFakeNvr({ hang: true });
    try {
      const client = new DahuaClient({ host: '127.0.0.1', port: nvr.port, username: USER, password: PASS, timeoutMs: 300, fetchImpl: realFetch });
      await expect(client.probe()).rejects.toMatchObject({ code: 'timeout' });
    } finally {
      await nvr.close();
    }
  });

  it('reports an unreachable recorder', async () => {
    const client = new DahuaClient({ host: '127.0.0.1', port: 1, username: USER, password: PASS, timeoutMs: 2000, fetchImpl: realFetch });
    const err = await client.probe().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(DahuaError);
    expect((err as DahuaError).code).toBe('unreachable');
  });
});

describe('snapshots', () => {
  it('fetches a JPEG snapshot with digest auth', async () => {
    const nvr = await startFakeNvr();
    try {
      const client = new DahuaClient({ host: '127.0.0.1', port: nvr.port, username: USER, password: PASS, fetchImpl: realFetch });
      const bytes = new Uint8Array(await client.snapshot(2));
      expect([...bytes.slice(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
      expect(nvr.log.some((r) => r.url === '/cgi-bin/snapshot.cgi?channel=2' && r.auth?.startsWith('Digest'))).toBe(true);
    } finally {
      await nvr.close();
    }
  });

  it('wrong password: one attempt, then auth error', async () => {
    const nvr = await startFakeNvr();
    try {
      const client = new DahuaClient({ host: '127.0.0.1', port: nvr.port, username: USER, password: 'bad', fetchImpl: realFetch });
      await expect(client.snapshot(1)).rejects.toMatchObject({ code: 'auth' });
      expect(nvr.log.filter((r) => r.auth).length).toBe(1);
    } finally {
      await nvr.close();
    }
  });

  it('rejects invalid channels without a request', async () => {
    const client = new DahuaClient({ host: '127.0.0.1', port: 1, username: USER, password: PASS, fetchImpl: realFetch });
    await expect(client.snapshot(0)).rejects.toMatchObject({ code: 'http' });
  });
});

describe('recording search', () => {
  it('runs create → findFile → findNextFile → close → destroy and parses the files', async () => {
    const nvr = await startFakeNvr();
    try {
      const client = new DahuaClient({ host: '127.0.0.1', port: nvr.port, username: USER, password: PASS, fetchImpl: realFetch });
      const from = new Date(2026, 10, 9).getTime();
      const recs = await client.findRecordings(1, from, from + 86_399_000);
      expect(recs).toHaveLength(2);
      expect(recs[1]).toMatchObject({ event: true, events: ['VideoMotion'] });
      const actions = nvr.log
        .filter((r) => r.auth && r.url.startsWith('/cgi-bin/mediaFileFind.cgi'))
        .map((r) => new URL(r.url, 'http://x').searchParams.get('action'));
      expect(actions).toEqual(['factory.create', 'findFile', 'findNextFile', 'close', 'destroy']);
      const find = nvr.log.find((r) => r.auth && r.url.includes('action=findFile'))!.url;
      expect(find).toContain('condition.StartTime=2026-11-09%2000%3A00%3A00');
    } finally {
      await nvr.close();
    }
  });

  it('no recordings: empty result and the search object is still released', async () => {
    const nvr = await startFakeNvr();
    try {
      const client = new DahuaClient({ host: '127.0.0.1', port: nvr.port, username: USER, password: PASS, fetchImpl: realFetch });
      expect(await client.findRecordings(2, 0, 1000)).toEqual([]);
      expect(nvr.log.some((r) => r.auth && r.url.includes('action=destroy'))).toBe(true);
    } finally {
      await nvr.close();
    }
  });
});

describe('PTZ', () => {
  it('reads caps (Dahua spells tilt "Tile"), moves and stops', async () => {
    const nvr = await startFakeNvr();
    try {
      const client = new DahuaClient({ host: '127.0.0.1', port: nvr.port, username: USER, password: PASS, fetchImpl: realFetch });
      expect(await client.ptzCaps(1)).toEqual({ pan: true, tilt: true, zoom: false, presets: false });
      expect(await client.ptzCaps(2)).toEqual({ pan: false, tilt: false, zoom: false, presets: false });
      await client.ptzMove(1, 'start', 'Left', 99);
      await client.ptzMove(1, 'stop', 'Left');
      await client.ptzPreset(1, 3);
      await client.ptzSetPreset(1, 4);
      await client.ptzClearPreset(1, 4);
      const urls = nvr.log.filter((r) => r.auth && r.url.includes('ptz.cgi?action=st')).map((r) => r.url);
      expect(urls).toEqual([
        '/cgi-bin/ptz.cgi?action=start&channel=1&code=Left&arg1=0&arg2=8&arg3=0',
        '/cgi-bin/ptz.cgi?action=stop&channel=1&code=Left&arg1=0&arg2=4&arg3=0',
        '/cgi-bin/ptz.cgi?action=start&channel=1&code=GotoPreset&arg1=0&arg2=3&arg3=0',
        '/cgi-bin/ptz.cgi?action=start&channel=1&code=SetPreset&arg1=0&arg2=4&arg3=0',
        '/cgi-bin/ptz.cgi?action=start&channel=1&code=ClearPreset&arg1=0&arg2=4&arg3=0',
      ]);
    } finally {
      await nvr.close();
    }
  });

  it('rejects unsafe commands, channels and presets without a request', async () => {
    const client = new DahuaClient({ host: '127.0.0.1', port: 1, username: USER, password: PASS, fetchImpl: realFetch });
    await expect(client.ptzMove(1, 'start', 'Reboot' as never)).rejects.toMatchObject({ code: 'http' });
    await expect(client.ptzMove(0, 'start', 'Up')).rejects.toMatchObject({ code: 'http' });
    await expect(client.ptzPreset(1, 0)).rejects.toMatchObject({ code: 'http' });
    await expect(client.ptzSetPreset(1, 256)).rejects.toMatchObject({ code: 'http' });
    await expect(client.ptzClearPreset(1, 0)).rejects.toMatchObject({ code: 'http' });
  });
});

describe('motion events', () => {
  it('merges motion + smart motion channels; 400 "Error" counts as none', async () => {
    const nvr = await startFakeNvr();
    try {
      const client = new DahuaClient({ host: '127.0.0.1', port: nvr.port, username: USER, password: PASS, fetchImpl: realFetch });
      expect(await client.motionChannels()).toEqual([2, 4]);
      expect(await client.activeEventChannels('CrossLineDetection')).toEqual([]);
    } finally {
      await nvr.close();
    }
  });

  it('a wrong password throws (so the watcher stops) after one login attempt', async () => {
    const nvr = await startFakeNvr();
    try {
      const client = new DahuaClient({ host: '127.0.0.1', port: nvr.port, username: USER, password: 'bad', fetchImpl: realFetch });
      await expect(client.motionChannels()).rejects.toMatchObject({ code: 'auth' });
      expect(nvr.log.filter((r) => r.auth).length).toBe(1);
    } finally {
      await nvr.close();
    }
  });

  it('rejects unsafe event codes', async () => {
    const client = new DahuaClient({ host: '127.0.0.1', port: 1, username: USER, password: PASS, fetchImpl: realFetch });
    await expect(client.activeEventChannels('x&action=reboot')).rejects.toMatchObject({ code: 'http' });
  });
});

describe('Dahua text parsers', () => {
  it('parses key=value bodies with CRLF and "=" in values', () => {
    expect(parseKeyValue('a=1\r\nb=x=y\r\n\r\nnoequals\r\n=bad')).toEqual({ a: '1', b: 'x=y' });
  });

  it('parses sparse channel title tables', () => {
    expect(parseChannelTitles('table.ChannelTitle[0].Name=A\r\ntable.ChannelTitle[3].Name=D\r\nother=1')).toEqual([
      'A',
      '',
      '',
      'D',
    ]);
  });

  it('parses VideoLoss event indexes into 1-based channels', () => {
    expect(parseEventChannels('channels[0]=2\r\nchannels[1]=3\r\nchannels[2]=2\r\nother=9')).toEqual([3, 4]);
    expect(parseEventChannels('Error\r\n')).toEqual([]);
  });
});
