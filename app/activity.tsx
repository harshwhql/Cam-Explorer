import { router } from 'expo-router';
import { useMemo } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { formatDuration, formatRelative } from '@/core/format';
import { recentFirst, type MotionEvent } from '@/core/motionLog';
import type { Camera } from '@/core/types';
import { useNow } from '@/hooks/lifecycle';
import { useCameras } from '@/hooks/useCameras';
import { useMotionLogStore } from '@/storage/motionLogStore';
import { useAppStore } from '@/storage/store';
import { Focusable } from '@/ui/Focusable';
import { Button, IconBadge, Icon } from '@/ui/controls';
import { Screen } from '@/ui/Screen';
import { colors, radius, space, type } from '@/ui/theme';

/** Local motion history: what moved, where, and when. Nothing leaves the device. */
export default function ActivityScreen() {
  const log = useMotionLogStore((s) => s.log);
  const clearAll = useMotionLogStore((s) => s.clearAll);
  const { cameras } = useCameras();
  const hour24 = useAppStore((s) => s.settings.clock24h);
  const seconds = useAppStore((s) => s.settings.showSeconds);
  const clock = useMemo(() => ({ hour24, seconds }), [hour24, seconds]);
  const now = useNow(15000);

  const byId = useMemo(() => new Map(cameras.map((c) => [c.id, c] as const)), [cameras]);
  const events = useMemo(() => recentFirst(log).slice(0, 150), [log]);

  const confirmClear = () =>
    Alert.alert('Clear activity?', 'This removes the local motion history on this device.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: () => clearAll() },
    ]);

  return (
    <Screen
      title="Recent activity"
      subtitle="Motion detected by your recorders — stored only on this device"
      actions={log.length ? <Button icon="trash-can-outline" label="Clear" variant="ghost" compact onPress={confirmClear} /> : undefined}
    >
      {events.length === 0 ? (
        <View style={styles.empty}>
          <IconBadge icon="motion-sensor" color={colors.textDim} size={56} />
          <Text style={styles.emptyTitle}>No motion yet</Text>
          <Text style={styles.emptyBody}>
            When a CP Plus / Dahua recorder reports motion, it appears here. Turn this off any time under
            Settings → Motion.
          </Text>
        </View>
      ) : (
        events.map((e, i) => (
          <ActivityRow key={e.id} event={e} camera={byId.get(e.cameraId)} now={now} clock={clock} first={i === 0} />
        ))
      )}
    </Screen>
  );
}

function ActivityRow({
  event,
  camera,
  now,
  clock,
  first,
}: {
  event: MotionEvent;
  camera: Camera | undefined;
  now: number;
  clock: { hour24: boolean; seconds: boolean };
  first: boolean;
}) {
  const active = event.end === null;
  const duration = active ? now - event.start : event.end! - event.start;
  const open = camera ? () => router.push({ pathname: '/camera/[id]', params: { id: camera.id } }) : undefined;

  return (
    <Focusable
      accessibilityRole="button"
      accessibilityLabel={camera ? `Open ${camera.name}` : 'Camera removed'}
      onPress={open}
      disabled={!camera}
      lift={1.02}
      hasTVPreferredFocus={first}
      style={(focused) => [styles.row, focused && styles.rowFocused, !camera && styles.rowGone]}
    >
      {(focused) => (
        <>
          <IconBadge icon="motion-sensor" color={active ? colors.live : colors.warn} />
          <View style={styles.rowText}>
            <Text numberOfLines={1} style={[styles.name, focused && styles.textFocused]}>
              {camera?.name ?? 'Camera removed'}
            </Text>
            <Text numberOfLines={1} style={[styles.sub, focused && styles.subFocused]}>
              {camera?.deviceName ? `${camera.deviceName} · ` : ''}
              {active ? 'active now' : `lasted ${formatDuration(duration)}`}
            </Text>
          </View>
          {active ? (
            <View style={styles.livePill}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>LIVE</Text>
            </View>
          ) : (
            <Text style={[styles.time, focused && styles.subFocused]}>{formatRelative(event.start, now, clock)}</Text>
          )}
          {camera ? <Icon name="chevron-right" size={20} color={focused ? colors.bg : colors.textFaint} /> : null}
        </>
      )}
    </Focusable>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: space.md, paddingVertical: space.xxl },
  emptyTitle: { color: colors.text, fontSize: type.subtitle, fontWeight: '700' },
  emptyBody: { color: colors.textDim, fontSize: type.body, textAlign: 'center', maxWidth: 460, lineHeight: 21 },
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
  rowGone: { opacity: 0.55 },
  rowText: { flex: 1, gap: 2 },
  name: { color: colors.text, fontSize: type.body, fontWeight: '600' },
  sub: { color: colors.textDim, fontSize: type.label },
  textFocused: { color: colors.bg },
  subFocused: { color: '#3A4554' },
  time: { color: colors.textDim, fontSize: type.label, fontWeight: '600' },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(43,214,123,0.14)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.live },
  liveText: { color: colors.live, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
});
