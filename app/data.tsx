import { router } from 'expo-router';
import { useMemo, type ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { hasPersonalData, summarizeStoredData } from '@/core/storageSummary';
import { useCameras } from '@/hooks/useCameras';
import { useMotionLogStore } from '@/storage/motionLogStore';
import { usePinStore } from '@/storage/pinStore';
import { useAppStore } from '@/storage/store';
import { Card, Icon, ListRow, SectionTitle } from '@/ui/controls';
import { Screen } from '@/ui/Screen';
import { colors, radius, space, type } from '@/ui/theme';

interface Item {
  icon: ComponentProps<typeof Icon>['name'];
  label: string;
  value: number;
  hint?: string;
}

/**
 * A transparent inventory of everything the app keeps on this device — the concrete backing for
 * the local-only promise. Counts only; no passwords, no camera imagery, nothing leaves the device.
 */
export default function DataScreen() {
  const devices = useAppStore((s) => s.devices);
  const settings = useAppStore((s) => s.settings);
  const motionCount = useMotionLogStore((s) => s.log.length);
  const hasPin = usePinStore((s) => s.hasPin);
  const { cameras } = useCameras();

  const summary = useMemo(
    () =>
      summarizeStoredData({
        devices: devices.length,
        cameras: cameras.length,
        groups: settings.groups.length,
        favorites: settings.favorites.length,
        ptzPresets: settings.ptzPresets,
        motionEvents: motionCount,
        pinSet: hasPin,
      }),
    [devices.length, cameras.length, settings.groups.length, settings.favorites.length, settings.ptzPresets, motionCount, hasPin],
  );

  const items: Item[] = [
    { icon: 'cctv', label: summary.devices === 1 ? 'Recorder' : 'Recorders', value: summary.devices },
    { icon: 'camera-outline', label: summary.cameras === 1 ? 'Camera' : 'Cameras', value: summary.cameras },
    { icon: 'folder-multiple-outline', label: summary.groups === 1 ? 'Group' : 'Groups', value: summary.groups },
    { icon: 'star-outline', label: 'Favourites', value: summary.favorites },
    {
      icon: 'map-marker-radius-outline',
      label: summary.presetLabels === 1 ? 'PTZ preset' : 'PTZ presets',
      value: summary.presetLabels,
      hint: summary.presetCameras > 0 ? `on ${summary.presetCameras} camera${summary.presetCameras === 1 ? '' : 's'}` : undefined,
    },
    { icon: 'motion-sensor', label: summary.motionEvents === 1 ? 'Motion event' : 'Motion events', value: summary.motionEvents },
  ];

  return (
    <Screen title="Stored on this device" subtitle="Everything CamExplorer keeps — and nothing it sends anywhere">
      <View style={styles.grid}>
        {items.map((it) => (
          <View key={it.label} style={styles.tile}>
            <Icon name={it.icon} size={22} color={colors.accent} />
            <Text style={styles.value}>{it.value}</Text>
            <Text style={styles.label} numberOfLines={1}>
              {it.label}
            </Text>
            {it.hint ? (
              <Text style={styles.hint} numberOfLines={1}>
                {it.hint}
              </Text>
            ) : null}
          </View>
        ))}
      </View>

      <Card style={styles.promise}>
        <View style={styles.promiseHead}>
          <Icon name="shield-lock-outline" size={20} color={colors.teal} />
          <Text style={styles.promiseTitle}>Private by design</Text>
        </View>
        <Text style={styles.line}>• Everything above lives only on this device — no cloud, no account, no analytics.</Text>
        <Text style={styles.line}>• Recorder passwords are encrypted in the Android Keystore, never shown, logged or backed up.</Text>
        <Text style={styles.line}>• Motion history is camera id and timestamps only — never any video or images.</Text>
        <Text style={styles.line}>• {hasPin ? 'A PIN protects changes on this device.' : 'No PIN is set yet.'}</Text>
        <Text style={styles.line}>
          • {hasPersonalData(summary) ? 'Clear or move any of it below — it is yours.' : 'Nothing personal is stored yet.'}
        </Text>
      </Card>

      <SectionTitle>Manage</SectionTitle>
      <ListRow
        title="Recent activity"
        subtitle="Review or clear the local motion history"
        icon="motion-sensor"
        onPress={() => router.push('/activity')}
      />
      <ListRow
        title="Backup & transfer"
        subtitle="Copy your setup to another TV — passwords never leave this device"
        icon="database-export-outline"
        onPress={() => router.push('/transfer')}
      />
      <ListRow
        title="Settings"
        subtitle="Remove all devices and settings from this device"
        icon="cog-outline"
        onPress={() => router.push('/settings')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 120,
    alignItems: 'center',
    gap: 2,
    paddingVertical: space.md,
    paddingHorizontal: space.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  value: { color: colors.text, fontSize: type.title, fontWeight: '800', marginTop: space.xs },
  label: { color: colors.textDim, fontSize: type.caption, fontWeight: '600', letterSpacing: 0.3, textTransform: 'uppercase' },
  hint: { color: colors.textFaint, fontSize: type.caption },
  promise: { gap: space.xs, marginTop: space.lg },
  promiseHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.xs },
  promiseTitle: { color: colors.text, fontSize: type.body, fontWeight: '700' },
  line: { color: colors.textDim, fontSize: type.label, lineHeight: 20 },
});
