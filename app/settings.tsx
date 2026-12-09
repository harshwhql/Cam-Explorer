import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import type { GridFill, StreamQuality } from '@/core/types';
import { useAppStore } from '@/storage/store';
import { Screen } from '@/ui/Screen';
import { Button, Card, ListRow, SectionTitle, Segmented, Stepper, ToggleRow } from '@/ui/controls';
import { colors, radius, space, type } from '@/ui/theme';
import { PinGate } from '@/components/PinGate';
import { usePinStore } from '@/storage/pinStore';
import { canPopUp, getDecoderCapabilities, openOverlaySettings, type DecoderInfo } from 'rtsp-player';

function decoderLine(label: string, d: DecoderInfo | null | undefined): string {
  if (!d) return `${label}: not available`;
  const res = d.maxWidth && d.maxHeight ? `, up to ${d.maxWidth}×${d.maxHeight}` : '';
  return `${label}: ${d.hardware ? 'hardware' : 'software'}, ${d.maxInstances} streams${res}`;
}

function SettingsScreen() {
  const settings = useAppStore((s) => s.settings);
  const update = useAppStore((s) => s.updateSettings);
  const resetAll = useAppStore((s) => s.resetAll);
  const caps = useMemo(() => getDecoderCapabilities(), []);
  const [popupAllowed, setPopupAllowed] = useState(canPopUp);
  const hasPin = usePinStore((s) => s.hasPin);
  const removePin = usePinStore((s) => s.removePin);
  const confirmRemovePin = () =>
    Alert.alert('Remove PIN?', 'Anyone with the remote will be able to change devices and settings.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => removePin() },
    ]);

  const qualityOptions: { value: StreamQuality; label: string }[] = [
    { value: 'sub', label: 'Sub stream (light)' },
    { value: 'main', label: 'Main stream (sharp)' },
  ];
  const fillOptions: { value: GridFill; label: string; icon: 'aspect-ratio' | 'crop' }[] = [
    { value: 'contain', label: 'Letterbox', icon: 'aspect-ratio' },
    { value: 'cover', label: 'Fill & crop', icon: 'crop' },
  ];

  const confirmReset = () =>
    Alert.alert('Remove everything?', 'All devices, saved passwords and settings will be deleted from this device.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove all',
        style: 'destructive',
        onPress: async () => {
          await resetAll();
          await removePin();
          router.dismissAll();
        },
      },
    ]);

  return (
    <Screen title="Settings">
      <SectionTitle>Video</SectionTitle>
      <Segmented label="Grid quality" value={settings.gridQuality} options={qualityOptions} onChange={(v) => update({ gridQuality: v })} />
      <Segmented
        label="Full screen quality"
        value={settings.fullscreenQuality}
        options={qualityOptions}
        onChange={(v) => update({ fullscreenQuality: v })}
      />
      <Segmented label="Fill tiles" value={settings.gridFill} options={fillOptions} onChange={(v) => update({ gridFill: v })} />
      <ToggleRow label="Show camera names" value={settings.showLabels} onChange={(v) => update({ showLabels: v })} />
      <Stepper
        label="Reconnect a frozen stream after"
        value={settings.stallTimeoutSec}
        min={3}
        max={60}
        suffix="s"
        onChange={(v) => update({ stallTimeoutSec: v })}
      />

      <SectionTitle>Clock</SectionTitle>
      <ToggleRow label="24-hour clock" value={settings.clock24h} onChange={(v) => update({ clock24h: v })} />
      <ToggleRow label="Show seconds" value={settings.showSeconds} onChange={(v) => update({ showSeconds: v })} />

      <SectionTitle>Organise</SectionTitle>
      <ListRow title="Arrange cameras" subtitle="Favourites and order in the grid" icon="sort" onPress={() => router.push('/cameras')} />
      <ListRow title="Camera groups" subtitle="Filter the grid by group (e.g. Perimeter, Indoors)" icon="folder-multiple-outline" onPress={() => router.push('/groups')} />
      <ListRow title="Recent activity" subtitle="Local motion history on this device" icon="motion-sensor" onPress={() => router.push('/activity')} />
      <ListRow title="Device health" subtitle="Check which recorders are online right now" icon="heart-pulse" onPress={() => router.push('/health')} />
      <ListRow title="Backup & transfer" subtitle="Copy your setup to another TV (no passwords)" icon="database-export-outline" onPress={() => router.push('/transfer')} />

      <SectionTitle>Motion</SectionTitle>
      <ToggleRow
        label="Motion awareness"
        description="Highlight cameras when the recorder detects motion and give them live video first"
        value={settings.motionAware}
        onChange={(v) => update({ motionAware: v })}
      />
      <ToggleRow
        label="Active cameras first"
        description="Reorder the grid so cameras with motion move to the front (needs motion awareness)"
        value={settings.gridSort === 'activity'}
        onChange={(v) => update({ gridSort: v ? 'activity' : 'manual' })}
      />
      <ToggleRow
        label="Keep activity history"
        description="Remember recent motion (camera and time only) so you can review it. Stored on this device, never uploaded."
        value={settings.motionHistory}
        onChange={(v) => update({ motionHistory: v })}
      />
      <ToggleRow
        label="Motion pop-up"
        description="While you watch something else, show a camera with motion in a small window"
        value={settings.motionPopup}
        onChange={(v) => update({ motionPopup: v })}
      />
      {settings.motionPopup && !popupAllowed ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Allow “Display over other apps”</Text>
          <Text style={styles.cardLine}>
            Android needs this permission before the app can come forward on motion. On phones and tablets use the
            button below. TVs hide this setting — run this once from a computer with ADB:
          </Text>
          <Text style={styles.code} selectable>
            adb shell appops set com.camexplorer.app SYSTEM_ALERT_WINDOW allow
          </Text>
          <View style={styles.row}>
            <Button label="Open permission settings" icon="open-in-new" compact onPress={() => openOverlaySettings()} />
            <Button label="Check again" icon="refresh" compact variant="ghost" onPress={() => setPopupAllowed(canPopUp())} />
          </View>
        </View>
      ) : null}

      <SectionTitle>Tour &amp; cycle</SectionTitle>
      <ToggleRow
        label="Tour mode"
        description="Automatically cycle through pages of cameras in the grid when nobody touches the remote"
        value={settings.tourEnabled}
        onChange={(v) => update({ tourEnabled: v })}
      />
      {settings.tourEnabled ? (
        <Stepper
          label="Show each page for"
          value={settings.tourIntervalSec}
          min={5}
          max={300}
          step={5}
          suffix="s"
          onChange={(v) => update({ tourIntervalSec: v })}
        />
      ) : null}
      <ToggleRow
        label="Auto-cycle in full screen"
        description="When watching one camera full screen, move to the next on a timer until you touch the remote"
        value={settings.fullscreenCycle}
        onChange={(v) => update({ fullscreenCycle: v })}
      />
      {settings.fullscreenCycle ? (
        <Stepper
          label="Show each camera for"
          value={settings.cycleIntervalSec}
          min={3}
          max={120}
          suffix="s"
          onChange={(v) => update({ cycleIntervalSec: v })}
        />
      ) : null}

      <SectionTitle>This device</SectionTitle>
      <Card>
        <Text style={styles.cardTitle}>
          {caps?.manufacturer ?? 'Unknown'} {caps?.model ?? ''}
        </Text>
        <Text style={styles.cardLine}>{decoderLine('H.264', caps?.h264)}</Text>
        <Text style={styles.cardLine}>{decoderLine('H.265', caps?.h265)}</Text>
      </Card>

      <SectionTitle>PIN lock</SectionTitle>
      {hasPin ? (
        <>
          <ToggleRow
            label="Lock the whole app"
            description="Ask for the PIN when opening the app, not only for Settings and Devices"
            value={settings.pinLockApp}
            onChange={(v) => update({ pinLockApp: v })}
          />
          <View style={styles.row}>
            <Button label="Change PIN" icon="lock-reset" compact onPress={() => router.push('/pin')} />
            <Button label="Remove PIN" icon="lock-open-variant-outline" compact variant="danger" onPress={confirmRemovePin} />
          </View>
        </>
      ) : (
        <ListRow
          title="Set a PIN"
          subtitle="Stop others changing devices and settings (or opening the app)"
          icon="lock-outline"
          onPress={() => router.push('/pin')}
        />
      )}

      <SectionTitle>Privacy & security</SectionTitle>
      <ListRow
        title="Stored on this device"
        subtitle="See exactly what's kept locally — nothing is uploaded"
        icon="shield-lock-outline"
        onPress={() => router.push('/data')}
      />
      <ListRow
        title="Viewing away from home"
        subtitle="Watch safely through a VPN — never open router ports"
        icon="earth"
        onPress={() => router.push('/remote-access')}
      />
      <Card>
        <Text style={styles.cardLine}>• Works only on your local network. No cloud, no account, no analytics.</Text>
        <Text style={styles.cardLine}>• Passwords are encrypted with the Android Keystore and never shown or logged.</Text>
        <Text style={styles.cardLine}>• Recorder logins use Digest authentication; plain-text Basic logins are refused.</Text>
        <Text style={styles.cardLine}>• A wrong password is never retried automatically, so your recorder won’t lock the account.</Text>
        <Text style={styles.cardLine}>• Motion history and all settings stay on this device; nothing is included in Android cloud backups.</Text>
      </Card>

      <SectionTitle>About</SectionTitle>
      <ListRow
        title="Keyboard & remote"
        subtitle="Every shortcut for a TV remote or a keyboard"
        icon="keyboard-outline"
        onPress={() => router.push('/shortcuts')}
      />
      <Text style={styles.cardLine}>CamExplorer {Constants.expoConfig?.version ?? ''}</Text>

      <View style={styles.danger}>
        <Button label="Remove all devices and settings" icon="trash-can-outline" variant="danger" onPress={confirmReset} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.xs,
  },
  cardTitle: { color: colors.text, fontSize: type.body, fontWeight: '700', marginBottom: space.xs },
  cardLine: { color: colors.textDim, fontSize: type.label, lineHeight: 20 },
  danger: { marginTop: space.xl, alignItems: 'flex-start' },
  code: { color: colors.teal, fontSize: type.label, fontFamily: 'monospace', marginVertical: space.xs },
  row: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap', marginTop: space.xs },
});

/** Locked behind the app PIN when one is set. */
export default function SettingsScreenGated() {
  return (
    <PinGate scope="settings">
      <SettingsScreen />
    </PinGate>
  );
}
