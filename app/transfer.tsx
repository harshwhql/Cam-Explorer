import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Share, StyleSheet, Text, TextInput, View } from 'react-native';

import { exportSetup, parseBundle, planImport, type ParseResult } from '@/core/transfer';
import { PinGate } from '@/components/PinGate';
import { useAppStore } from '@/storage/store';
import { Banner, Button, Card, Icon, SectionTitle, Segmented, ToggleRow } from '@/ui/controls';
import { Screen } from '@/ui/Screen';
import { colors, isTV, radius, space, type } from '@/ui/theme';

type Mode = 'merge' | 'replace';

function TransferScreen() {
  const devices = useAppStore((s) => s.devices);
  const settings = useAppStore((s) => s.settings);
  const saveDevice = useAppStore((s) => s.saveDevice);
  const removeDevice = useAppStore((s) => s.removeDevice);
  const updateSettings = useAppStore((s) => s.updateSettings);

  const exportText = useMemo(() => exportSetup(devices, settings), [devices, settings]);

  const [paste, setPaste] = useState('');
  const [parsed, setParsed] = useState<ParseResult | null>(null);
  const [mode, setMode] = useState<Mode>('merge');
  const [applyDisplay, setApplyDisplay] = useState(true);
  const [busy, setBusy] = useState(false);

  const preview = () => setParsed(parseBundle(paste));

  const plan = parsed?.ok ? planImport(devices, parsed.devices) : null;

  const share = async () => {
    try {
      await Share.share({ message: exportText, title: 'CamExplorer backup' });
    } catch {
      // user dismissed, or Share unavailable on this surface
    }
  };

  const doImport = async () => {
    if (!parsed?.ok) return;
    setBusy(true);
    try {
      if (mode === 'replace') {
        const keep = new Set(parsed.devices.map((d) => d.id));
        for (const d of devices) if (!keep.has(d.id)) await removeDevice(d.id);
      }
      // Bundles never carry passwords: saveDevice(device) keeps an existing password (same id) and
      // leaves new recorders password-less until the user enters one in the device editor.
      for (const d of parsed.devices) await saveDevice(d);
      if (applyDisplay) updateSettings(parsed.settings);
      const newCount = plan?.added.length ?? 0;
      Alert.alert(
        'Setup imported',
        `${parsed.devices.length} recorder${parsed.devices.length === 1 ? '' : 's'} imported.` +
          (newCount > 0
            ? `\n\n${newCount} new recorder${newCount === 1 ? '' : 's'} need a password — open each under Devices and enter it.`
            : ''),
        [{ text: 'Open Devices', onPress: () => router.replace('/devices') }, { text: 'Done' }],
      );
      setPaste('');
      setParsed(null);
    } catch (e) {
      Alert.alert('Import failed', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = () => {
    if (!parsed?.ok) return;
    if (mode === 'replace' && devices.length > 0) {
      Alert.alert(
        'Replace all devices?',
        'This removes recorders that are not in the backup (and their saved passwords), then imports the backup.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Replace', style: 'destructive', onPress: doImport },
        ],
      );
    } else {
      void doImport();
    }
  };

  return (
    <Screen title="Backup & transfer" subtitle="Move your setup to another TV — without any passwords">
      <Banner
        tone="info"
        icon="shield-check-outline"
        text="Backups contain recorders and display preferences only. Passwords never leave the Keystore, so you re-enter them once on the new device."
      />

      <SectionTitle>Export this setup</SectionTitle>
      {devices.length === 0 ? (
        <Text style={styles.muted}>Add a recorder first — there is nothing to back up yet.</Text>
      ) : (
        <>
          <Text style={styles.muted}>
            {devices.length} recorder{devices.length === 1 ? '' : 's'}. Copy the text below, or share it to another device.
          </Text>
          <View style={styles.actions}>
            {!isTV ? <Button label="Share backup" icon="share-variant-outline" variant="primary" onPress={share} /> : null}
          </View>
          <TextInput
            style={styles.code}
            value={exportText}
            editable={false}
            multiline
            selectTextOnFocus
            scrollEnabled
            accessibilityLabel="Backup text — select all to copy"
          />
          <Text style={styles.hint}>Tip: long-press the text to select all and copy it.</Text>
        </>
      )}

      <SectionTitle>Import a setup</SectionTitle>
      <TextInput
        style={styles.code}
        value={paste}
        onChangeText={(t) => {
          setPaste(t);
          if (parsed) setParsed(null);
        }}
        placeholder="Paste a CamExplorer backup here"
        placeholderTextColor={colors.textFaint}
        multiline
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel="Paste backup text"
      />
      <View style={styles.actions}>
        <Button label="Preview" icon="eye-outline" onPress={preview} disabled={!paste.trim()} />
      </View>

      {parsed && !parsed.ok ? <Banner tone="danger" icon="alert-outline" text={parsed.error} /> : null}

      {parsed?.ok && plan ? (
        <Card style={styles.preview}>
          <View style={styles.previewHead}>
            <Icon name="download-outline" size={22} color={colors.accent} />
            <Text style={styles.previewTitle}>
              {parsed.devices.length} recorder{parsed.devices.length === 1 ? '' : 's'} in this backup
            </Text>
          </View>
          <Text style={styles.muted}>
            {plan.added.length} new · {plan.overwritten.length} already here{mode === 'merge' ? ' (will be updated)' : ''}
          </Text>

          <Segmented<Mode>
            label="How to import"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'merge', label: 'Merge', icon: 'call-merge' },
              { value: 'replace', label: 'Replace all', icon: 'swap-horizontal' },
            ]}
          />
          <ToggleRow
            label="Also apply display settings"
            description="Layout, clock, motion and tour preferences from the backup"
            value={applyDisplay}
            onChange={setApplyDisplay}
          />
          <Button
            label={busy ? 'Importing…' : mode === 'replace' ? 'Replace & import' : 'Import'}
            icon="content-save-move-outline"
            variant="primary"
            disabled={busy}
            onPress={confirmImport}
          />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.textDim, fontSize: type.label, lineHeight: 20 },
  hint: { color: colors.textFaint, fontSize: type.caption },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  code: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1.5,
    borderRadius: radius.md,
    color: colors.text,
    fontSize: type.label,
    fontFamily: isTV ? undefined : 'monospace',
    padding: space.md,
    minHeight: 120,
    maxHeight: 220,
    textAlignVertical: 'top',
  },
  preview: { gap: space.md },
  previewHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  previewTitle: { color: colors.text, fontSize: type.subtitle, fontWeight: '700', flex: 1 },
});

/** Locked behind the app PIN when one is set (a backup lists recorder addresses). */
export default function TransferScreenGated() {
  return (
    <PinGate scope="settings">
      <TransferScreen />
    </PinGate>
  );
}
