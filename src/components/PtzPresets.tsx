import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { MAX_PRESETS } from '@/core/presets';
import type { PtzPreset } from '@/core/types';
import { Focusable } from '@/ui/Focusable';
import { Button, Icon, Overlay, TextField } from '@/ui/controls';
import { colors, radius, space, type } from '@/ui/theme';

/**
 * Saved PTZ positions for one camera. Tap a preset to recall it; "Save current view" stores the
 * camera's current position into the next free slot on the recorder (the label is kept on-device).
 * Works with touch and a TV remote — every control is focusable.
 */
export function PtzPresets({
  presets,
  suggestedName,
  onGoto,
  onSave,
  onRename,
  onDelete,
  onClose,
}: {
  presets: PtzPreset[];
  /** Pre-filled name for a new preset, e.g. "Preset 3". */
  suggestedName: string;
  onGoto: (slot: number) => void;
  onSave: (name: string) => void;
  onRename: (slot: number, name: string) => void;
  onDelete: (slot: number) => void;
  onClose: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState(suggestedName);
  // The slot whose label is being edited inline, and the working text for it.
  const [editSlot, setEditSlot] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const full = presets.length >= MAX_PRESETS;

  const beginAdd = () => {
    setEditSlot(null);
    setName(suggestedName);
    setAdding(true);
  };
  const confirmAdd = () => {
    onSave(name);
    setAdding(false);
  };
  const beginRename = (p: PtzPreset) => {
    setAdding(false);
    setEditSlot(p.slot);
    setEditName(p.name);
  };
  const confirmRename = () => {
    if (editSlot !== null) onRename(editSlot, editName);
    setEditSlot(null);
  };

  return (
    <Overlay onClose={onClose} align="center">
      <View style={styles.head}>
        <Icon name="map-marker-radius-outline" size={22} color={colors.accent} />
        <Text style={styles.title}>Presets</Text>
      </View>
      <Text style={styles.hint}>Saved camera positions on this recorder. Tap one to point the camera there.</Text>

      {presets.length === 0 ? (
        <Text style={styles.empty}>No presets yet. Aim the camera, then save this view.</Text>
      ) : (
        <View style={styles.list}>
          {presets.map((p, i) =>
            editSlot === p.slot ? (
              <View key={p.slot} style={styles.editRow}>
                <TextField
                  label={`Rename preset #${p.slot}`}
                  value={editName}
                  onChangeText={setEditName}
                  autoFocus
                  maxLength={40}
                  onSubmitEditing={confirmRename}
                  style={styles.nameField}
                  accessibilityLabel="Preset name"
                />
                <View style={styles.addActions}>
                  <Button label="Save" icon="check" variant="primary" onPress={confirmRename} />
                  <Button label="Cancel" icon="close" variant="ghost" onPress={() => setEditSlot(null)} />
                </View>
              </View>
            ) : (
              <View key={p.slot} style={styles.row}>
                <Focusable
                  accessibilityRole="button"
                  accessibilityLabel={`Go to ${p.name}`}
                  hasTVPreferredFocus={i === 0}
                  onPress={() => onGoto(p.slot)}
                  lift={1.01}
                  style={(f) => [styles.goto, f && styles.gotoFocused]}
                >
                  {(f) => (
                    <>
                      <Icon name="map-marker" size={18} color={f ? colors.bg : colors.accent} />
                      <Text numberOfLines={1} style={[styles.name, f && styles.nameFocused]}>
                        {p.name}
                      </Text>
                      <Text style={[styles.slot, f && styles.nameFocused]}>#{p.slot}</Text>
                    </>
                  )}
                </Focusable>
                <Focusable
                  accessibilityRole="button"
                  accessibilityLabel={`Rename ${p.name}`}
                  onPress={() => beginRename(p)}
                  lift={1.02}
                  style={(f) => [styles.icon, f && styles.iconFocused]}
                >
                  {(f) => <Icon name="pencil-outline" size={18} color={f ? colors.bg : colors.textDim} />}
                </Focusable>
                <Focusable
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${p.name}`}
                  onPress={() => onDelete(p.slot)}
                  lift={1.02}
                  style={(f) => [styles.icon, f && styles.delFocused]}
                >
                  {(f) => <Icon name="trash-can-outline" size={18} color={f ? colors.bg : colors.danger} />}
                </Focusable>
              </View>
            ),
          )}
        </View>
      )}

      {adding ? (
        <View style={styles.addRow}>
          <TextField
            label="Preset name"
            value={name}
            onChangeText={setName}
            autoFocus
            maxLength={40}
            onSubmitEditing={confirmAdd}
            style={styles.nameField}
            accessibilityLabel="Preset name"
          />
          <View style={styles.addActions}>
            <Button label="Save" icon="check" variant="primary" onPress={confirmAdd} />
            <Button label="Cancel" icon="close" variant="ghost" onPress={() => setAdding(false)} />
          </View>
        </View>
      ) : (
        <View style={styles.actions}>
          <Button
            label={full ? 'All 6 presets used' : 'Save current view'}
            icon="plus"
            variant="primary"
            disabled={full}
            onPress={beginAdd}
          />
          <Button label="Close" icon="close" variant="ghost" onPress={onClose} />
        </View>
      )}
    </Overlay>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { color: colors.text, fontSize: type.subtitle, fontWeight: '800' },
  hint: { color: colors.textDim, fontSize: type.label, lineHeight: 19, marginTop: space.xs, marginBottom: space.sm },
  empty: { color: colors.textDim, fontSize: type.body, paddingVertical: space.md },
  list: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'stretch', gap: space.sm },
  goto: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm + 2,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  gotoFocused: { backgroundColor: colors.focus, borderColor: colors.focus },
  name: { flex: 1, color: colors.text, fontSize: type.body, fontWeight: '600' },
  nameFocused: { color: colors.bg },
  slot: { color: colors.textFaint, fontSize: type.caption, fontWeight: '700' },
  icon: {
    width: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconFocused: { backgroundColor: colors.focus, borderColor: colors.focus },
  delFocused: { backgroundColor: colors.danger, borderColor: colors.danger },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: space.md },
  addRow: { marginTop: space.sm, gap: space.sm },
  editRow: { gap: space.sm, padding: space.sm, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.focus },
  nameField: { marginBottom: 0 },
  addActions: { flexDirection: 'row', gap: space.md },
});
