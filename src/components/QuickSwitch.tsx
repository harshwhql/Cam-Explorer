import { useEffect, useMemo, useState } from 'react';
import { BackHandler, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { MotionMap } from '@/core/motion';
import { rankCameras, type CameraRef } from '@/core/search';
import type { Camera } from '@/core/types';
import { Focusable } from '@/ui/Focusable';
import { Icon, Overlay, SearchField } from '@/ui/controls';
import { colors, radius, space, type } from '@/ui/theme';

/**
 * A searchable "jump to camera" overlay. Type a name, device or grid number; Enter (or OK on
 * the first row) opens it. Works with touch, D-pad focus, and a keyboard on web.
 */
export function QuickSwitch({
  cameras,
  motion,
  favorites,
  onSelect,
  onClose,
}: {
  cameras: Camera[];
  motion: MotionMap;
  favorites: string[];
  onSelect: (camera: Camera) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const refs = useMemo<CameraRef[]>(() => cameras.map((camera, i) => ({ camera, number: i + 1 })), [cameras]);
  const results = useMemo(() => rankCameras(refs, query), [refs, query]);

  // Back (Android/TV) and Escape (web) close the overlay.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = () => {
    const top = results[0];
    if (top) onSelect(top.camera);
  };

  return (
    <Overlay onClose={onClose} align="top">
      <View style={styles.header}>
        <Text style={styles.title}>Jump to camera</Text>
        <Focusable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} lift={1} style={styles.close}>
          <Icon name="close" size={20} color={colors.textDim} />
        </Focusable>
      </View>
      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder="Search by name, recorder or number…"
        autoFocus={Platform.OS !== 'android' || !isTVPlatform()}
        onSubmitEditing={submit}
        accessibilityLabel="Search cameras"
      />
      <ScrollView style={styles.list} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.listContent}>
        {results.length === 0 ? (
          <Text style={styles.empty}>No cameras match “{query.trim()}”.</Text>
        ) : (
          results.map((r, i) => (
            <Focusable
              key={r.camera.id}
              testID={`qs-${r.camera.id}`}
              accessibilityRole="button"
              accessibilityLabel={`Open ${r.camera.name}`}
              onPress={() => onSelect(r.camera)}
              hasTVPreferredFocus={i === 0}
              lift={1}
              style={(focused) => [styles.row, focused && styles.rowFocused]}
            >
              {(focused) => (
                <>
                  <Text style={[styles.num, focused && styles.numFocused]}>{r.number}</Text>
                  <View style={styles.rowText}>
                    <Text numberOfLines={1} style={[styles.name, focused && styles.textFocused]}>
                      {r.camera.name}
                    </Text>
                    <Text numberOfLines={1} style={[styles.sub, focused && styles.subFocused]}>
                      {r.camera.deviceName}
                    </Text>
                  </View>
                  {favorites.includes(r.camera.id) ? (
                    <Icon name="star" size={15} color={focused ? colors.bg : colors.warn} />
                  ) : null}
                  {motion[r.camera.id] ? <View style={styles.motionDot} /> : null}
                  <Icon name="chevron-right" size={20} color={focused ? colors.bg : colors.textFaint} />
                </>
              )}
            </Focusable>
          ))
        )}
      </ScrollView>
    </Overlay>
  );
}

function isTVPlatform(): boolean {
  return Platform.isTV === true;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, color: colors.text, fontSize: type.subtitle, fontWeight: '800' },
  close: { padding: space.xs, borderRadius: radius.md },
  list: { maxHeight: 360 },
  listContent: { gap: space.sm, paddingVertical: 2 },
  empty: { color: colors.textDim, fontSize: type.body, padding: space.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm + 2,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowFocused: { backgroundColor: colors.focus, borderColor: colors.focus },
  num: {
    color: colors.textDim,
    fontSize: type.label,
    fontWeight: '800',
    minWidth: 26,
    textAlign: 'center',
  },
  numFocused: { color: colors.bg },
  rowText: { flex: 1, gap: 1 },
  name: { color: colors.text, fontSize: type.body, fontWeight: '600' },
  sub: { color: colors.textDim, fontSize: type.caption },
  textFocused: { color: colors.bg },
  subFocused: { color: '#3A4554' },
  motionDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.warn },
});
