import { useEffect, useMemo, useState } from 'react';
import { BackHandler, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { MotionMap } from '@/core/motion';
import { rankCameras, suggestedOrder, type CameraRef } from '@/core/search';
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
  recentIds = [],
  lastSeenLabel,
  onSelect,
  onClose,
}: {
  cameras: Camera[];
  motion: MotionMap;
  favorites: string[];
  /** Camera ids with recent motion, most-recent first — shown first when the search is empty. */
  recentIds?: string[];
  /** Short "last motion" age for a camera (e.g. "3m"), or undefined when there's none to show. */
  lastSeenLabel?: (cameraId: string) => string | undefined;
  onSelect: (camera: Camera) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const refs = useMemo<CameraRef[]>(() => cameras.map((camera, i) => ({ camera, number: i + 1 })), [cameras]);
  const searching = query.trim().length > 0;
  const suggested = useMemo(() => suggestedOrder(refs, recentIds, favorites), [refs, recentIds, favorites]);
  const results = useMemo(() => (searching ? rankCameras(refs, query) : suggested.order), [refs, query, searching, suggested]);
  // Index of the first row that is not a "recently active" suggestion (for the divider label).
  const recentCount = searching ? 0 : suggested.recentCount;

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
          results.map((r, i) => {
            const ageLabel = lastSeenLabel?.(r.camera.id);
            return (
            <View key={r.camera.id}>
              {recentCount > 0 && i === 0 ? <Text style={styles.section}>Recently active</Text> : null}
              {recentCount > 0 && i === recentCount ? <Text style={styles.section}>All cameras</Text> : null}
              <Focusable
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
                  {motion[r.camera.id] ? (
                    <View style={styles.motionDot} />
                  ) : ageLabel ? (
                    <View style={styles.agePill}>
                      <Icon name="motion-sensor" size={11} color={focused ? colors.bg : colors.textDim} />
                      <Text style={[styles.ageText, focused && styles.textFocused]}>{ageLabel}</Text>
                    </View>
                  ) : null}
                  <Icon name="chevron-right" size={20} color={focused ? colors.bg : colors.textFaint} />
                </>
              )}
              </Focusable>
            </View>
            );
          })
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
  section: {
    color: colors.textFaint,
    fontSize: type.caption,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    paddingHorizontal: space.xs,
    paddingTop: space.xs,
    paddingBottom: space.xs,
  },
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
  agePill: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ageText: { color: colors.textDim, fontSize: type.caption, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
