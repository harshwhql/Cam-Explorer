import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { driftSeverity, formatBytes, formatDrift, storagePercent, type DriftSeverity } from '@/core/diagnostics';
import { formatClock } from '@/core/format';
import { type HealthTone, healthLabel, healthTone } from '@/core/health';
import { useDeviceDiagnostics } from '@/hooks/useDeviceDiagnostics';
import { PinGate } from '@/components/PinGate';
import { useAppStore } from '@/storage/store';
import { Button, Card } from '@/ui/controls';
import { Screen } from '@/ui/Screen';
import { colors, radius, space, type } from '@/ui/theme';

const toneColor: Record<HealthTone, string> = {
  ok: colors.live,
  warn: colors.warn,
  bad: colors.danger,
  muted: colors.textFaint,
};
const driftColor: Record<DriftSeverity, string> = { ok: colors.live, warn: colors.warn, bad: colors.danger };

function RecorderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { device, data, loading, refresh } = useDeviceDiagnostics(id);
  const hour24 = useAppStore((s) => s.settings.clock24h);

  if (!device) {
    return (
      <Screen title="Recorder">
        <Text style={styles.muted}>This device is no longer available.</Text>
      </Screen>
    );
  }

  const edit = () => router.push({ pathname: '/devices/edit', params: { id: device.id } });
  const online = data.status === 'online';
  const dot = toneColor[healthTone(data.status)];
  const isRtsp = device.kind === 'rtsp';

  return (
    <Screen
      title={device.name}
      subtitle={device.kind === 'dahua' ? device.host : 'RTSP camera'}
      actions={
        <>
          {device.kind === 'dahua' ? (
            <Button icon="refresh" compact variant="ghost" disabled={loading} onPress={refresh} accessibilityLabel="Refresh" />
          ) : null}
          <Button icon="pencil-outline" compact variant="ghost" onPress={edit} accessibilityLabel="Edit device" />
        </>
      }
    >
      <Card style={styles.statusCard}>
        <View style={[styles.dot, { backgroundColor: dot }]} />
        <View style={styles.flex}>
          <Text style={[styles.statusLabel, { color: dot }]}>{healthLabel(data.status)}</Text>
          {data.detail ? <Text style={styles.muted}>{data.detail}</Text> : null}
          {isRtsp ? (
            <Text style={styles.muted}>RTSP cameras have no management API — open the device to test the live stream.</Text>
          ) : null}
        </View>
        {loading ? <ActivityIndicator color={colors.accent} /> : null}
      </Card>

      {data.status === 'auth' || data.status === 'insecure' ? (
        <Button label="Fix sign-in" icon="key-outline" variant="primary" onPress={edit} />
      ) : null}

      {online ? (
        <>
          <Card>
            <Text style={styles.cardTitle}>Recorder</Text>
            <Info label="Model" value={data.model ?? 'Unknown'} />
            {data.serial ? <Info label="Serial" value={data.serial} /> : null}
            {data.firmware ? <Info label="Firmware" value={data.firmware} /> : null}
            <Info label="Channels" value={`${device.kind === 'dahua' ? device.channels.length : 1}`} />
          </Card>

          {data.recorderTime !== undefined && data.drift !== undefined ? (
            <Card>
              <Text style={styles.cardTitle}>Clock</Text>
              <Info label="Recorder time" value={formatClock(data.recorderTime, { hour24, seconds: true })} />
              <View style={styles.driftRow}>
                <Text style={styles.infoLabel}>Drift vs this device</Text>
                <View style={[styles.pill, { borderColor: driftColor[driftSeverity(data.drift)] }]}>
                  <Text style={[styles.pillText, { color: driftColor[driftSeverity(data.drift)] }]}>{formatDrift(data.drift)}</Text>
                </View>
              </View>
              {driftSeverity(data.drift) !== 'ok' ? (
                <Text style={styles.muted}>A large clock drift makes recording timestamps and motion times misleading. Set the recorder’s time/NTP.</Text>
              ) : null}
            </Card>
          ) : null}

          {data.storage ? (
            <Card>
              <Text style={styles.cardTitle}>Storage</Text>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${storagePercent(data.storage)}%` }, storagePercent(data.storage) >= 90 && styles.barFull]} />
              </View>
              <Text style={styles.muted}>
                {formatBytes(data.storage.usedBytes)} of {formatBytes(data.storage.totalBytes)} used ({storagePercent(data.storage)}%)
              </Text>
            </Card>
          ) : null}

          {device.kind === 'dahua' ? (
            <Card>
              <Text style={styles.cardTitle}>Cameras</Text>
              {device.channels.map((c) => {
                const loss = data.videoLoss.includes(c.number);
                const tone = loss ? colors.danger : c.enabled ? colors.live : colors.textFaint;
                return (
                  <View key={c.number} style={styles.chRow}>
                    <View style={[styles.chDot, { backgroundColor: tone }]} />
                    <Text style={styles.chName} numberOfLines={1}>
                      {c.name}
                    </Text>
                    <Text style={styles.chMeta}>
                      {loss ? 'No signal' : c.enabled ? `CH${c.number}` : 'Hidden'}
                    </Text>
                  </View>
                );
              })}
            </Card>
          ) : null}
        </>
      ) : null}

      {isRtsp ? <Button label="Test live stream" icon="play-circle-outline" onPress={edit} /> : null}
    </Screen>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.textDim, fontSize: type.label, lineHeight: 20 },
  flex: { flex: 1, gap: 2 },
  statusCard: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  dot: { width: 14, height: 14, borderRadius: 7 },
  statusLabel: { fontSize: type.subtitle, fontWeight: '700' },
  cardTitle: { color: colors.text, fontSize: type.body, fontWeight: '700', marginBottom: space.xs },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md, paddingVertical: 3 },
  infoLabel: { color: colors.textDim, fontSize: type.label },
  infoValue: { color: colors.text, fontSize: type.label, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  driftRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 3 },
  pill: { borderWidth: 1.5, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 2 },
  pillText: { fontSize: type.label, fontWeight: '700' },
  barTrack: { height: 10, borderRadius: 5, backgroundColor: colors.surfaceRaised, overflow: 'hidden', marginVertical: space.xs },
  barFill: { height: '100%', backgroundColor: colors.accent, borderRadius: 5 },
  barFull: { backgroundColor: colors.warn },
  chRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 5 },
  chDot: { width: 9, height: 9, borderRadius: 5 },
  chName: { color: colors.text, fontSize: type.label, fontWeight: '600', flex: 1 },
  chMeta: { color: colors.textDim, fontSize: type.caption, fontWeight: '600' },
});

/** Locked behind the app PIN when one is set (reveals recorder host and serial). */
export default function RecorderScreenGated() {
  return (
    <PinGate scope="settings">
      <RecorderScreen />
    </PinGate>
  );
}
