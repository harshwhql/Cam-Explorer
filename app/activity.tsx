import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Share, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  ACTIVITY_WINDOWS,
  DEFAULT_ACTIVITY_WINDOW_MS,
  buildActivityReport,
  cameraIdsWithActivity,
  eventsForCamera,
  eventsWithin,
  summarizeActivity,
  windowLabel,
} from '@/core/activityStats';
import { formatDuration, formatRelative } from '@/core/format';
import { recentFirst, type MotionEvent } from '@/core/motionLog';
import type { Camera } from '@/core/types';
import { useNow } from '@/hooks/lifecycle';
import { useCameras } from '@/hooks/useCameras';
import { useMotionLogStore } from '@/storage/motionLogStore';
import { useAppStore } from '@/storage/store';
import { Focusable } from '@/ui/Focusable';
import { Button, Card, Chip, ChipRow, IconBadge, Icon, Overlay } from '@/ui/controls';
import { Screen } from '@/ui/Screen';
import { colors, isTV, radius, space, type } from '@/ui/theme';

/** Local motion history: what moved, where, and when. Nothing leaves the device. */
export default function ActivityScreen() {
  const log = useMotionLogStore((s) => s.log);
  const clearAll = useMotionLogStore((s) => s.clearAll);
  const clearCamera = useMotionLogStore((s) => s.clearCamera);
  const { cameras, byDevice } = useCameras();
  const hour24 = useAppStore((s) => s.settings.clock24h);
  const seconds = useAppStore((s) => s.settings.showSeconds);
  const clock = useMemo(() => ({ hour24, seconds }), [hour24, seconds]);
  const now = useNow(15000);

  const [filter, setFilter] = useState<string | null>(null);
  const [windowMs, setWindowMs] = useState(DEFAULT_ACTIVITY_WINDOW_MS);
  const [reportOpen, setReportOpen] = useState(false);

  const byId = useMemo(() => new Map(cameras.map((c) => [c.id, c] as const)), [cameras]);
  // Everything on this screen is scoped to the chosen window, so counts, chips and the list agree.
  const windowed = useMemo(() => eventsWithin(log, now, windowMs), [log, now, windowMs]);
  const summary = useMemo(() => summarizeActivity(log, now, windowMs), [log, now, windowMs]);
  const filterIds = useMemo(() => cameraIdsWithActivity(windowed), [windowed]);
  const windowText = windowLabel(windowMs);

  // Clear a stale filter if that camera has aged out of the window.
  const activeFilter = filter && filterIds.includes(filter) ? filter : null;

  const events = useMemo(() => {
    const src = activeFilter ? eventsForCamera(windowed, activeFilter) : windowed;
    return recentFirst(src).slice(0, 150);
  }, [windowed, activeFilter]);

  const report = useMemo(
    // Only build the report while its panel is open (the list already drives on-screen updates).
    () => (reportOpen ? buildActivityReport(log, now, clock, (id) => byId.get(id)?.name, windowMs) : ''),
    [reportOpen, log, now, clock, byId, windowMs],
  );

  const nameOf = (id: string) => byId.get(id)?.name ?? 'Camera removed';
  const busiestName = summary.busiest ? nameOf(summary.busiest.cameraId) : null;
  const totalMotionMs = useMemo(() => summary.perCamera.reduce((ms, c) => ms + c.activeMs, 0), [summary]);

  const confirmClear = () =>
    Alert.alert('Clear activity?', 'This removes the local motion history on this device.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: () => clearAll() },
    ]);

  const confirmClearCamera = (id: string, name: string) =>
    Alert.alert(`Clear ${name} history?`, 'This forgets this camera’s motion history on this device. Other cameras are unaffected.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: () => {
          clearCamera(id);
          setFilter(null);
        },
      },
    ]);

  const shareReport = async () => {
    try {
      await Share.share({ message: report, title: 'CamExplorer — recent activity' });
    } catch {
      // user dismissed, or Share unavailable on this surface
    }
  };

  return (
    <Screen
      title="Recent activity"
      subtitle="Motion detected by your recorders — stored only on this device"
      actions={
        log.length ? (
          <>
            <Button icon="file-document-outline" label="Report" variant="ghost" compact onPress={() => setReportOpen(true)} />
            <Button icon="trash-can-outline" label="Clear" variant="ghost" compact onPress={confirmClear} />
          </>
        ) : undefined
      }
    >
      {summary.total === 0 && log.length === 0 ? (
        <View style={styles.empty}>
          <IconBadge icon="motion-sensor" color={colors.textDim} size={56} />
          <Text style={styles.emptyTitle}>No motion yet</Text>
          <Text style={styles.emptyBody}>
            When a CP Plus / Dahua recorder reports motion, it appears here. Turn this off any time under
            Settings → Motion.
          </Text>
        </View>
      ) : (
        <>
          <ChipRow style={styles.windows}>
            {ACTIVITY_WINDOWS.map((w) => (
              <Chip
                key={w.label}
                label={w.label}
                selected={windowMs === w.ms}
                onPress={() => setWindowMs(w.ms)}
                accessibilityLabel={`Show the last ${w.label}`}
              />
            ))}
          </ChipRow>

          <Card style={styles.stats}>
            <Stat value={String(summary.total)} label={`in ${windowText}`} />
            <View style={styles.statDivider} />
            <Stat value={String(summary.perCamera.length)} label={summary.perCamera.length === 1 ? 'camera' : 'cameras'} />
            <View style={styles.statDivider} />
            {summary.activeNow > 0 ? (
              <Stat value={String(summary.activeNow)} label="active now" tone={colors.live} />
            ) : summary.perCamera.length > 1 && busiestName ? (
              <Stat value={busiestName} label={`busiest · ${summary.busiest!.count}`} small />
            ) : totalMotionMs > 0 ? (
              <Stat value={formatDuration(totalMotionMs)} label="in motion" small />
            ) : (
              <Stat value="—" label="quiet" />
            )}
          </Card>

          {filterIds.length > 1 ? (
            <ChipRow style={styles.filters}>
              <Chip label="All" icon="motion-sensor" count={summary.total} selected={!activeFilter} onPress={() => setFilter(null)} />
              {filterIds.map((id) => (
                <Chip
                  key={id}
                  label={nameOf(id)}
                  count={summary.perCamera.find((c) => c.cameraId === id)?.count}
                  selected={activeFilter === id}
                  onPress={() => setFilter(id)}
                />
              ))}
            </ChipRow>
          ) : null}

          {activeFilter ? (
            <View style={styles.cameraActions}>
              <Button
                icon="trash-can-outline"
                label={`Clear ${nameOf(activeFilter)} history`}
                variant="ghost"
                compact
                onPress={() => confirmClearCamera(activeFilter, nameOf(activeFilter))}
              />
            </View>
          ) : null}

          {events.length === 0 ? (
            <Text style={styles.noneHere}>No motion in the last {windowText}.</Text>
          ) : (
            events.map((e, i) => {
              const camera = byId.get(e.cameraId);
              const canPlayback = camera ? byDevice.get(camera.deviceId)?.kind === 'dahua' : false;
              return (
                <ActivityRow key={e.id} event={e} camera={camera} canPlayback={canPlayback} now={now} clock={clock} first={i === 0} />
              );
            })
          )}
        </>
      )}

      {reportOpen ? (
        <Overlay onClose={() => setReportOpen(false)} align="center">
          <View style={styles.reportHead}>
            <Icon name="file-document-outline" size={22} color={colors.accent} />
            <Text style={styles.reportTitle}>Activity report</Text>
          </View>
          <Text style={styles.reportHint}>Last {windowText} — camera names and counts only, stored on this device.</Text>
          <TextInput
            style={styles.reportText}
            value={report}
            editable={false}
            multiline
            selectTextOnFocus
            scrollEnabled
            accessibilityLabel="Activity report — select all to copy"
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

function Stat({ value, label, tone, small }: { value: string; label: string; tone?: string; small?: boolean }) {
  return (
    <View style={styles.stat}>
      <Text numberOfLines={1} style={[styles.statValue, small && styles.statValueSmall, tone ? { color: tone } : null]}>
        {value}
      </Text>
      <Text numberOfLines={1} style={styles.statLabel}>
        {label}
      </Text>
    </View>
  );
}

function ActivityRow({
  event,
  camera,
  canPlayback,
  now,
  clock,
  first,
}: {
  event: MotionEvent;
  camera: Camera | undefined;
  canPlayback: boolean;
  now: number;
  clock: { hour24: boolean; seconds: boolean };
  first: boolean;
}) {
  const active = event.end === null;
  const duration = active ? now - event.start : event.end! - event.start;
  // A finished episode on a recorder jumps straight to its recording ("show me what happened");
  // a live episode, or an RTSP camera with no recordings, opens the live view instead.
  const toRecording = !active && canPlayback;
  const open = camera
    ? () =>
        toRecording
          ? router.push({ pathname: '/playback/[id]', params: { id: camera.id, t: String(event.start) } })
          : router.push({ pathname: '/camera/[id]', params: { id: camera.id } })
    : undefined;

  return (
    <Focusable
      accessibilityRole="button"
      accessibilityLabel={camera ? (toRecording ? `Play ${camera.name} recording` : `Open ${camera.name}`) : 'Camera removed'}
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
              {toRecording ? ' · tap to watch' : ''}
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
          {camera ? (
            <Icon name={toRecording ? 'play-circle-outline' : 'chevron-right'} size={20} color={focused ? colors.bg : colors.textFaint} />
          ) : null}
        </>
      )}
    </Focusable>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: space.md, paddingVertical: space.xxl },
  emptyTitle: { color: colors.text, fontSize: type.subtitle, fontWeight: '700' },
  emptyBody: { color: colors.textDim, fontSize: type.body, textAlign: 'center', maxWidth: 460, lineHeight: 21 },
  stats: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingVertical: space.md },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { color: colors.text, fontSize: type.title, fontWeight: '800' },
  statValueSmall: { fontSize: type.subtitle },
  statLabel: { color: colors.textDim, fontSize: type.caption, fontWeight: '600', letterSpacing: 0.3, textTransform: 'uppercase' },
  statDivider: { width: 1, alignSelf: 'stretch', marginVertical: space.xs, backgroundColor: colors.border },
  windows: { marginHorizontal: -space.xs, marginBottom: space.sm },
  filters: { marginHorizontal: -space.xs },
  cameraActions: { flexDirection: 'row', marginTop: -space.xs, marginBottom: space.xs },
  noneHere: { color: colors.textDim, fontSize: type.label, paddingVertical: space.lg, textAlign: 'center' },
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
