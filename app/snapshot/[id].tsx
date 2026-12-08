import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, Share, StyleSheet, Text, View } from 'react-native';

import { bytesToBase64, isJpeg } from '@/core/base64';
import { DahuaClient, DahuaError } from '@/core/dahua';
import { formatClock } from '@/core/format';
import { snapshotFilename } from '@/core/snapshot';
import type { DahuaDevice } from '@/core/types';
import { useCameras } from '@/hooks/useCameras';
import { cachedPassword } from '@/storage/secrets';
import { useAppStore } from '@/storage/store';
import { Button, Icon } from '@/ui/controls';
import { colors, fill, radius, space, type } from '@/ui/theme';

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; dataUri: string; bytes: Uint8Array; at: number }
  | { kind: 'error'; message: string };

/** Freeze-frame still of a camera: a crisp JPEG you can read without video decode, and save/share. */
function SnapshotScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { cameras, byDevice } = useCameras();
  const hour24 = useAppStore((s) => s.settings.clock24h);
  const camera = cameras.find((c) => c.id === id);
  const device = camera ? byDevice.get(camera.deviceId) : undefined;
  const dahua = device?.kind === 'dahua' ? (device as DahuaDevice) : undefined;

  const [state, setState] = useState<State>({ kind: 'loading' });
  const [nonce, setNonce] = useState(0);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    if (!dahua || !camera) return;
    let alive = true;
    const client = new DahuaClient({
      host: dahua.host,
      port: dahua.httpPort,
      username: dahua.username,
      password: cachedPassword(dahua.id) ?? '',
      timeoutMs: 6000,
    });
    void (async () => {
      setState({ kind: 'loading' });
      setSaved(null);
      try {
        const bytes = await client.snapshot(camera.channel);
        if (!alive) return;
        if (!isJpeg(bytes)) throw new DahuaError('http', 'The recorder did not return an image');
        const dataUri = `data:image/jpeg;base64,${bytesToBase64(bytes)}`;
        setState({ kind: 'ready', dataUri, bytes: new Uint8Array(bytes), at: Date.now() });
      } catch (e) {
        if (!alive) return;
        setState({ kind: 'error', message: e instanceof DahuaError ? e.message : 'Could not capture a frame' });
      }
    })();
    return () => {
      alive = false;
    };
  }, [dahua, camera, nonce]);

  const save = useCallback(async () => {
    if (state.kind !== 'ready' || !camera || !device) return;
    const filename = snapshotFilename(device.name, camera.name, state.at);
    if (Platform.OS === 'web') {
      if (typeof document !== 'undefined') {
        const a = document.createElement('a');
        a.href = state.dataUri;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setSaved('Downloaded');
      }
      return;
    }
    try {
      // expo-file-system is bundled; write the JPEG bytes, then offer the OS share sheet.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const FS = require('expo-file-system') as typeof import('expo-file-system');
      const file = new FS.File(FS.Paths.cache, filename);
      file.write(state.bytes);
      setSaved('Saved');
      try {
        await Share.share({ url: file.uri, title: filename });
      } catch {
        // Share dismissed or unavailable (e.g. Android TV) — the file is still saved.
      }
    } catch (e) {
      setSaved(`Could not save: ${(e as Error).message}`);
    }
  }, [state, camera, device]);

  if (!camera || !device) {
    return (
      <View style={styles.root}>
        <Text style={styles.msg}>This camera is no longer available.</Text>
        <Button label="Close" icon="close" onPress={() => router.back()} hasTVPreferredFocus />
      </View>
    );
  }
  if (!dahua) {
    return (
      <View style={styles.root}>
        <Icon name="image-off-outline" size={56} color={colors.textDim} />
        <Text style={styles.msg}>Still capture needs a CP Plus / Dahua recorder. RTSP cameras don’t offer snapshots.</Text>
        <Button label="Close" icon="close" onPress={() => router.back()} hasTVPreferredFocus />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {state.kind === 'ready' ? <Image source={{ uri: state.dataUri }} style={fill} resizeMode="contain" /> : null}

      <View style={styles.topBar}>
        <Text style={styles.name} numberOfLines={1}>
          {camera.name}
        </Text>
        {state.kind === 'ready' ? (
          <Text style={styles.stamp}>{formatClock(state.at, { hour24, seconds: true })}</Text>
        ) : null}
      </View>

      {state.kind === 'loading' ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} size="large" />
          <Text style={styles.msg}>Capturing…</Text>
        </View>
      ) : null}
      {state.kind === 'error' ? (
        <View style={styles.center}>
          <Icon name="image-broken-variant" size={48} color={colors.danger} />
          <Text style={styles.msg}>{state.message}</Text>
        </View>
      ) : null}

      <View style={styles.controls}>
        <Button icon="camera-retake-outline" label="Recapture" onPress={() => setNonce((n) => n + 1)} hasTVPreferredFocus />
        {state.kind === 'ready' ? (
          <Button
            icon={Platform.OS === 'web' ? 'download' : 'share-variant-outline'}
            label={saved ?? (Platform.OS === 'web' ? 'Download' : 'Save / Share')}
            variant="primary"
            onPress={save}
          />
        ) : null}
        <Button icon="close" label="Close" variant="ghost" onPress={() => router.back()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.lg },
  center: { position: 'absolute', alignItems: 'center', gap: space.sm },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    backgroundColor: 'rgba(5,7,10,0.55)',
  },
  name: { color: colors.text, fontSize: type.subtitle, fontWeight: '700', flex: 1 },
  stamp: { color: colors.text, fontSize: type.label, fontWeight: '600', fontVariant: ['tabular-nums'] },
  msg: { color: colors.textDim, fontSize: type.body, textAlign: 'center', maxWidth: 420, lineHeight: 21 },
  controls: {
    position: 'absolute',
    bottom: space.xl,
    flexDirection: 'row',
    gap: space.md,
    backgroundColor: 'rgba(5,7,10,0.6)',
    padding: space.sm,
    borderRadius: radius.lg,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
});

export default SnapshotScreen;
