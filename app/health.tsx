import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Share, StyleSheet, Text, TextInput, View } from 'react-native';

import { formatRelative } from '@/core/format';
import { type DeviceHealth, type HealthTone, healthLabel, healthTone } from '@/core/health';
import { buildHealthReport } from '@/core/healthReport';
import type { Device } from '@/core/types';
import { useNow } from '@/hooks/lifecycle';
import { useDeviceHealth } from '@/hooks/useDeviceHealth';
import { PinGate } from '@/components/PinGate';
import { useAppStore } from '@/storage/store';
import { Focusable } from '@/ui/Focusable';
import { Banner, Button, Card, Icon, Overlay } from '@/ui/controls';
import { Screen } from '@/ui/Screen';
import { colors, isTV, radius, space, type } from '@/ui/theme';

const toneColor: Record<HealthTone, string> = {
  ok: colors.live,
  warn: colors.warn,
  bad: colors.danger,
  muted: colors.textFaint,
};

function HealthScreen() {
  const { list, summary, refreshing, refresh, checkedAt } = useDeviceHealth();
  const now = useNow(10000);
  const clock24h = useAppStore((s) => s.settings.clock24h);
  const showSeconds = useAppStore((s) => s.settings.showSeconds);
  const [reportOpen, setReportOpen] = useState(false);

  const report = useMemo(
    // Only build the report while its panel is open; `now` ticks every 10s (useNow) so the
    // timestamp stays fresh while shown, without rebuilding for a hidden panel.
    () => (reportOpen ? buildHealthReport(list, now, { hour24: clock24h, seconds: showSeconds }) : ''),
    [reportOpen, list, clock24h, showSeconds, now],
  );

  const shareReport = async () => {
    try {
      await Share.share({ message: report, title: 'CamExplorer — device health' });
    } catch {
      // user dismissed, or Share unavailable on this surface
    }
  };

  return (
    <Screen
      title="Device health"
      subtitle="Live status of every recorder — checked on this device only"
      actions={
        <>
          <Button
            icon="file-document-outline"
            label="Report"
            compact
            variant="ghost"
            disabled={list.length === 0}
            onPress={() => setReportOpen(true)}
          />
          <Button
            icon="refresh"
            label={refreshing ? 'Checking…' : 'Refresh'}
            compact
            variant="ghost"
            disabled={refreshing || list.length === 0}
            onPress={refresh}
          />
        </>
      }
    >
      {list.length === 0 ? (
        <View style={styles.empty}>
          <Icon name="lan-disconnect" size={56} color={colors.textDim} />
          <Text style={styles.emptyTitle}>No devices to check</Text>
          <Text style={styles.emptyBody}>Add a recorder under Devices and its status will show up here.</Text>
          <Button label="Go to Devices" icon="cctv" onPress={() => router.push('/devices')} hasTVPreferredFocus />
        </View>
      ) : (
        <>
          <Card style={styles.summary}>
            <SummaryTile icon="check-circle-outline" tone="ok" value={summary.online} label="Online" />
            <SummaryTile icon="alert-circle-outline" tone="warn" value={summary.attention} label="Attention" />
            <SummaryTile icon="lan-disconnect" tone="bad" value={summary.offline} label="Offline" />
            {summary.untested > 0 ? (
              <SummaryTile icon="help-circle-outline" tone="muted" value={summary.untested} label="To test" />
            ) : null}
          </Card>

          {summary.videoLoss > 0 ? (
            <Banner
              tone="warn"
              icon="video-off-outline"
              text={`${summary.videoLoss} camera input${summary.videoLoss === 1 ? ' reports' : 's report'} no video signal (cable unplugged or camera off).`}
            />
          ) : null}

          {list.map(({ device, health }, i) => (
            <HealthRow key={device.id} device={device} health={health} first={i === 0} />
          ))}

          <Text style={styles.footer}>
            {refreshing ? 'Checking recorders…' : checkedAt ? `Last checked ${formatRelative(checkedAt, now, { hour24: clock24h, seconds: showSeconds })}` : ' '}
            {'  ·  Status checks never retry a wrong password, to avoid locking the recorder.'}
          </Text>
        </>
      )}

      {reportOpen ? (
        <Overlay onClose={() => setReportOpen(false)} align="center">
          <View style={styles.reportHead}>
            <Icon name="file-document-outline" size={22} color={colors.accent} />
            <Text style={styles.reportTitle}>Health report</Text>
          </View>
          <Text style={styles.reportHint}>A plain-text snapshot — recorder names and LAN addresses only, never passwords.</Text>
          <TextInput
            style={styles.reportText}
            value={report}
            editable={false}
            multiline
            selectTextOnFocus
            scrollEnabled
            accessibilityLabel="Device health report — select all to copy"
          />
          <View style={styles.reportActions}>
            {!isTV ? <Button label="Share" icon="share-variant-outline" variant="primary" onPress={shareReport} /> : null}
            <Button label="Close" icon="close" variant="ghost" onPress={() => setReportOpen(false)} hasTVPreferredFocus />
          </View>
        </Overlay>
      ) : null}
    </Screen>
  );
}

function SummaryTile({ icon, tone, value, label }: { icon: React.ComponentProps<typeof Icon>['name']; tone: HealthTone; value: number; label: string }) {
  const c = toneColor[tone];
  return (
    <View style={styles.tile}>
      <Icon name={icon} size={22} color={c} />
      <Text style={[styles.tileValue, { color: c }]}>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

function HealthRow({ device, health, first }: { device: Device; health: DeviceHealth; first: boolean }) {
  const c = toneColor[healthTone(health.status)];
  const host = device.kind === 'dahua' ? device.host : 'RTSP camera';
  const detail =
    health.status === 'online'
      ? [health.detail, device.kind === 'dahua' ? `${device.channels.length} ch` : undefined].filter(Boolean).join(' · ')
      : health.detail;

  return (
    <Focusable
      accessibilityRole="button"
      accessibilityLabel={`${device.name}: ${healthLabel(health.status)}. Open diagnostics.`}
      onPress={() => router.push({ pathname: '/recorder/[id]', params: { id: device.id } })}
      lift={1.02}
      hasTVPreferredFocus={first}
      style={(focused) => [styles.row, focused && styles.rowFocused]}
    >
      {(focused) => (
        <>
          <View style={[styles.dot, { backgroundColor: c }]} />
          <View style={styles.rowText}>
            <Text numberOfLines={1} style={[styles.name, focused && styles.textFocused]}>
              {device.name}
            </Text>
            <Text numberOfLines={1} style={[styles.sub, focused && styles.subFocused]}>
              {host}
            </Text>
          </View>
          <View style={styles.rowRight}>
            <Text style={[styles.status, { color: focused ? colors.bg : c }]} numberOfLines={1}>
              {healthLabel(health.status)}
            </Text>
            {detail ? (
              <Text numberOfLines={1} style={[styles.statusSub, focused && styles.subFocused]}>
                {detail}
              </Text>
            ) : null}
            {health.videoLoss && health.videoLoss.length > 0 ? (
              <Text numberOfLines={1} style={[styles.loss, focused && styles.subFocused]}>
                No signal: {health.videoLoss.map((n) => `CH${n}`).join(', ')}
              </Text>
            ) : null}
          </View>
          <Icon name="chevron-right" size={20} color={focused ? colors.bg : colors.textFaint} />
        </>
      )}
    </Focusable>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: space.md, paddingVertical: space.xxl },
  emptyTitle: { color: colors.text, fontSize: type.subtitle, fontWeight: '700' },
  emptyBody: { color: colors.textDim, fontSize: type.body, textAlign: 'center', maxWidth: 420, lineHeight: 21 },
  summary: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'stretch', padding: space.md },
  tile: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: space.xs },
  tileValue: { fontSize: type.title, fontWeight: '800' },
  tileLabel: { color: colors.textDim, fontSize: type.caption, fontWeight: '600', letterSpacing: 0.4, textTransform: 'uppercase' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm + 2,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowFocused: { backgroundColor: colors.focus, borderColor: colors.focus },
  dot: { width: 12, height: 12, borderRadius: 6 },
  rowText: { flex: 1, gap: 2 },
  name: { color: colors.text, fontSize: type.body, fontWeight: '600' },
  sub: { color: colors.textDim, fontSize: type.label },
  rowRight: { alignItems: 'flex-end', gap: 2, maxWidth: '45%' },
  status: { fontSize: type.label, fontWeight: '700' },
  statusSub: { color: colors.textDim, fontSize: type.caption },
  loss: { color: colors.warn, fontSize: type.caption, fontWeight: '600' },
  textFocused: { color: colors.bg },
  subFocused: { color: '#3A4554' },
  footer: { color: colors.textFaint, fontSize: type.caption, marginTop: space.md, lineHeight: 16 },
  reportHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  reportTitle: { color: colors.text, fontSize: type.subtitle, fontWeight: '700' },
  reportHint: { color: colors.textDim, fontSize: type.label, lineHeight: 19, marginTop: space.xs, marginBottom: space.sm },
  reportText: {
    backgroundColor: colors.bg,
    borderColor: colors.border,
    borderWidth: 1.5,
    borderRadius: radius.md,
    color: colors.text,
    fontSize: type.label,
    fontFamily: isTV ? undefined : 'monospace',
    padding: space.md,
    minHeight: 180,
    maxHeight: 340,
    textAlignVertical: 'top',
  },
  reportActions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: space.md },
});

/** Locked behind the app PIN when one is set (fleet status reveals device names/hosts). */
export default function HealthScreenGated() {
  return (
    <PinGate scope="settings">
      <HealthScreen />
    </PinGate>
  );
}
