import { router } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CameraTile } from '@/components/CameraTile';
import { EmptyState } from '@/components/EmptyState';
import { PinGate } from '@/components/PinGate';
import { QuickSwitch } from '@/components/QuickSwitch';
import { formatAgoShort, formatClock } from '@/core/format';
import { sortByActivity } from '@/core/arrange';
import { favoriteCameras, groupCameraCount, visibleCameras } from '@/core/groups';
import { GRID_LAYOUTS, clampPage, gridShape, pageCount, pageItems, pickLiveIds, snapshotIntervalMs, stepPage } from '@/core/layout';
import { livePriority, motionOrder, type MotionMap } from '@/core/motion';
import { lastMotionByCamera, recentMotionCount } from '@/core/motionLog';
import { cameraIdsWithActivity, eventsWithin } from '@/core/activityStats';
import type { Camera, GridLayout } from '@/core/types';
import { useAppActive, useNow, useScreenFocused } from '@/hooks/lifecycle';
import { useCameras } from '@/hooks/useCameras';
import { useDigitKeys } from '@/hooks/useDigitKeys';
import { useRemote } from '@/hooks/useRemote';
import { useDecoderBudget } from '@/hooks/useDecoderBudget';
import { useMotionStore } from '@/storage/motionStore';
import { useMotionLogStore } from '@/storage/motionLogStore';
import { useAppStore } from '@/storage/store';
import { useUiStore } from '@/storage/uiStore';
import { Button, Chip, ChipRow, Icon } from '@/ui/controls';
import { colors, isTV, space, type } from '@/ui/theme';

const NO_MOTION: MotionMap = {};
const RECENT_WINDOW_MS = 60 * 60 * 1000; // badge counts motion in the last hour

const LAYOUT_LABEL: Record<GridLayout, string> = { 1: '1', 4: '2×2', 9: '3×3', 16: '4×4' };

function LiveScreen() {
  useKeepAwake();
  const { cameras: allCameras, byDevice } = useCameras();
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const online = useAppStore((s) => s.online);
  const appActive = useAppActive();
  const screenFocused = useScreenFocused();
  const active = appActive && screenFocused;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const portrait = height > width;
  const scrollGrid = portrait && !isTV;
  const budget = useDecoderBudget();

  const liveMotion = useMotionStore((s) => s.motion);
  const motion = settings.motionAware ? liveMotion : NO_MOTION;

  // "Favourites only" is an ephemeral grid filter (not persisted); it sits alongside the group
  // filter and the two are mutually exclusive.
  const [favOnly, setFavOnly] = useState(false);

  // Active group (or favourites) filters which cameras the grid shows; everything else (quick
  // switch, number keys, tile numbering) follows this filtered list so what you see is what you
  // type. With the activity sort on, cameras currently in motion are floated to the front.
  // The favourites filter only applies while there are favourites; if the last one is unstarred
  // (e.g. from the full-screen view) the grid falls back to "All" instead of showing nothing.
  const favActive = favOnly && settings.favorites.length > 0;
  const cameras = useMemo(() => {
    const base = favActive
      ? favoriteCameras(allCameras, settings.favorites)
      : visibleCameras(allCameras, settings.groups, settings.activeGroup);
    return settings.gridSort === 'activity' ? sortByActivity(base, motion) : base;
  }, [allCameras, favActive, settings.favorites, settings.groups, settings.activeGroup, settings.gridSort, motion]);

  const [showSwitch, setShowSwitch] = useState(false);
  const motionLog = useMotionLogStore((s) => s.log);
  const nowTick = useNow(30000);
  const recentMotion = useMemo(() => recentMotionCount(motionLog, nowTick, RECENT_WINDOW_MS), [motionLog, nowTick]);
  // Only cameras active in the last hour lead the switcher's "Recently active" section.
  const recentCameraIds = useMemo(
    () => cameraIdsWithActivity(eventsWithin(motionLog, nowTick, RECENT_WINDOW_MS)),
    [motionLog, nowTick],
  );
  const lastSeenById = useMemo(() => lastMotionByCamera(motionLog), [motionLog]);
  const lastSeenLabel = useCallback(
    (id: string): string | undefined => {
      if (!settings.motionAware) return undefined;
      const seen = lastSeenById[id];
      if (seen === undefined) return undefined;
      return formatAgoShort(seen, nowTick) || undefined;
    },
    [settings.motionAware, lastSeenById, nowTick],
  );

  // Web/desktop: "?" opens the keyboard & remote help from the grid.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (e.key === '?') router.push('/shortcuts');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Tiles beyond the hardware-decoder budget fall back to snapshots, so every layout is usable.
  const layouts = GRID_LAYOUTS;
  const layout = layouts.includes(settings.layout) ? settings.layout : layouts[layouts.length - 1]!;
  const shape = gridShape(layout, portrait && !isTV);
  const perPage = layout;
  const pages = pageCount(cameras.length, perPage);
  // Coming back from full screen: show + focus the camera that was being watched.
  // Derived during render; made permanent (settled) on the next grid interaction.
  const lastViewed = useUiStore((s) => s.lastViewedCameraId);
  const hintIdx = lastViewed ? cameras.findIndex((c) => c.id === lastViewed) : -1;
  const page = hintIdx >= 0 ? Math.floor(hintIdx / perPage) : clampPage(settings.page, cameras.length, perPage);
  const pageCams = useMemo(() => pageItems(cameras, page, perPage), [cameras, page, perPage]);

  // Hardware decoders are scarce on TVs (often only 2): the tile you're on and cameras with
  // motion stream live video, the rest refresh as snapshots.
  const [recentFocus, setRecentFocus] = useState<string[]>([]);
  const liveIds = useMemo(
    () => pickLiveIds(pageCams.map((c) => c.id), livePriority(recentFocus, motion), budget),
    [pageCams, recentFocus, motion, budget],
  );
  // Motion on cameras that are not on this page → offer a jump.
  const offPageMotion = useMemo(() => {
    const onPage = new Set(pageCams.map((c) => c.id));
    return motionOrder(motion)
      .filter((id) => !onPage.has(id))
      .map((id) => cameras.find((c) => c.id === id))
      .filter((c): c is Camera => !!c);
  }, [motion, pageCams, cameras]);
  const snapshotEvery = snapshotIntervalMs(pageCams.length - liveIds.size);

  // ---- focus bookkeeping (TV) ----
  const focusIdx = useRef<number>(-1);
  const [preferredIdx, setPreferredIdx] = useState(0);
  const preferred = hintIdx >= 0 ? hintIdx % perPage : preferredIdx;
  const lastActivity = useRef(0);
  useEffect(() => {
    lastActivity.current = Date.now();
  }, []);

  const settleHint = useCallback(() => {
    if (hintIdx < 0) return;
    setPreferredIdx(hintIdx % perPage);
    updateSettings({ page });
    useUiStore.getState().setLastViewed(null);
  }, [hintIdx, perPage, page, updateSettings]);

  const goPage = useCallback(
    (delta: number, focusAt?: number) => {
      if (pages <= 1) return;
      const next = stepPage(page, delta, cameras.length, perPage);
      const count = pageItems(cameras, next, perPage).length;
      useUiStore.getState().setLastViewed(null);
      setPreferredIdx(Math.min(focusAt ?? 0, Math.max(0, count - 1)));
      updateSettings({ page: next });
    },
    [pages, page, cameras, perPage, updateSettings],
  );

  const jumpTo = useCallback(
    (cam: Camera) => {
      const idx = cameras.findIndex((c) => c.id === cam.id);
      if (idx < 0) return;
      useUiStore.getState().setLastViewed(null);
      setPreferredIdx(idx % perPage);
      setRecentFocus((m) => [cam.id, ...m.filter((x) => x !== cam.id)].slice(0, 16));
      updateSettings({ page: Math.floor(idx / perPage) });
    },
    [cameras, perPage, updateSettings],
  );

  const setActiveGroup = useCallback(
    (groupId: string | null) => {
      useUiStore.getState().setLastViewed(null);
      setFavOnly(false);
      setPreferredIdx(0);
      focusIdx.current = -1;
      updateSettings({ activeGroup: groupId, page: 0 });
    },
    [updateSettings],
  );

  const showFavourites = useCallback(() => {
    useUiStore.getState().setLastViewed(null);
    setFavOnly(true);
    setPreferredIdx(0);
    focusIdx.current = -1;
    updateSettings({ activeGroup: null, page: 0 });
  }, [updateSettings]);

  useRemote((evt) => {
    if (!screenFocused || showSwitch) return;
    lastActivity.current = Date.now();
    const i = focusIdx.current;
    const col = i >= 0 ? i % shape.cols : -1;
    switch (evt.eventType) {
      case 'channelUp':
      case 'next':
      case 'fastForward':
        goPage(1);
        break;
      case 'channelDown':
      case 'previous':
      case 'rewind':
        goPage(-1);
        break;
      case 'right':
        if (i >= 0 && col === shape.cols - 1) goPage(1, i - col);
        break;
      case 'left':
        if (i >= 0 && col === 0) goPage(-1, i + shape.cols - 1);
        break;
      default:
        break;
    }
  });

  // Tour mode: auto-advance pages when nobody is using the remote.
  useEffect(() => {
    if (!settings.tourEnabled || pages <= 1 || !active || showSwitch) return;
    const t = setInterval(() => {
      if (Date.now() - lastActivity.current >= settings.tourIntervalSec * 1000) {
        lastActivity.current = Date.now();
        goPage(1, focusIdx.current >= 0 ? focusIdx.current : 0);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [settings.tourEnabled, settings.tourIntervalSec, pages, active, goPage, showSwitch]);

  const openCamera = useCallback((cam: Camera) => {
    router.push({ pathname: '/camera/[id]', params: { id: cam.id } });
  }, []);
  // Remote number keys: open camera N full screen.
  const digits = useDigitKeys(cameras.length, screenFocused && active && !showSwitch, (n) => {
    const cam = cameras[n - 1];
    if (cam) openCamera(cam);
  });
  const fixCamera = useCallback((cam: Camera) => {
    router.push({ pathname: '/devices/edit', params: { id: cam.deviceId } });
  }, []);

  const rows = useMemo(() => {
    const out: (Camera | null)[][] = [];
    for (let r = 0; r < shape.rows; r++) {
      const row: (Camera | null)[] = [];
      for (let c = 0; c < shape.cols; c++) row.push(pageCams[r * shape.cols + c] ?? null);
      // Drop fully-empty trailing rows on the last page (portrait phones).
      if (row.some(Boolean) || !portrait) out.push(row);
    }
    return out;
  }, [pageCams, shape.rows, shape.cols, portrait]);

  if (allCameras.length === 0) return <EmptyState />;

  const groupFilterActive = settings.activeGroup !== null;

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <TopBar
        layout={layout}
        layouts={layouts}
        page={page}
        pages={pages}
        clock24h={settings.clock24h}
        showSeconds={settings.showSeconds}
        recentMotion={recentMotion}
        onQuickSwitch={() => setShowSwitch(true)}
        onLayout={(l) => {
          useUiStore.getState().setLastViewed(null);
          setPreferredIdx(0);
          updateSettings({ layout: l, page: 0 });
        }}
        onPage={(d) => goPage(d)}
        onBarFocus={() => {
          focusIdx.current = -1;
        }}
      />
      {settings.groups.length > 0 || settings.favorites.length > 0 ? (
        <View style={styles.groupBar}>
          <ChipRow>
            <Chip
              label="All"
              icon="grid"
              selected={!groupFilterActive && !favActive}
              onPress={() => setActiveGroup(null)}
              onFocus={() => (focusIdx.current = -1)}
              count={allCameras.length}
              accessibilityLabel="Show all cameras"
            />
            {settings.favorites.length > 0 ? (
              <Chip
                label="Favourites"
                icon="star"
                selected={favActive}
                count={favoriteCameras(allCameras, settings.favorites).length}
                onPress={showFavourites}
                onFocus={() => (focusIdx.current = -1)}
                accessibilityLabel="Show favourite cameras"
              />
            ) : null}
            {settings.groups.map((g) => (
              <Chip
                key={g.id}
                label={g.name}
                icon="folder-outline"
                selected={!favActive && settings.activeGroup === g.id}
                count={groupCameraCount(g, allCameras)}
                onPress={() => setActiveGroup(g.id)}
                onFocus={() => (focusIdx.current = -1)}
              />
            ))}
          </ChipRow>
        </View>
      ) : null}
      {digits ? (
        <View style={styles.digits} pointerEvents="none">
          <Text style={styles.digitsText}>{digits}</Text>
        </View>
      ) : null}
      {offPageMotion.length ? (
        <View style={styles.motionBar}>
          <Button
            icon="motion-sensor"
            compact
            label={`Motion: ${offPageMotion.map((c) => c.name).slice(0, 3).join(', ')}${offPageMotion.length > 3 ? '…' : ''} — show`}
            onPress={() => jumpTo(offPageMotion[0]!)}
            onFocus={() => {
              focusIdx.current = -1;
            }}
            accessibilityLabel="Show camera with motion"
          />
        </View>
      ) : null}
      {!online ? (
        <View style={styles.offline}>
          <Icon name="wifi-off" size={16} color={colors.warn} />
          <Text style={styles.offlineText}>No network — cameras reconnect automatically when it is back</Text>
        </View>
      ) : null}
      {cameras.length === 0 ? (
        <EmptyGroup onShowAll={() => setActiveGroup(null)} onManage={() => router.push('/groups')} />
      ) : (
        /* Portrait phones: true 16:9 tiles in a scrolling column. TV / tablet / landscape: tiles fill the screen. */
        <GridContainer scroll={scrollGrid} gridKey={`${layout}-${page}-${settings.activeGroup ?? 'all'}`}>
          {rows.map((row, r) => (
            <View key={r} style={scrollGrid ? styles.rowScroll : styles.row}>
              {row.map((cam, c) => {
                const idx = r * shape.cols + c;
                return cam ? (
                  <View key={cam.id} style={scrollGrid ? styles.cellScroll : styles.cell}>
                    <CameraTile
                      camera={cam}
                      device={byDevice.get(cam.deviceId)}
                      quality={layout === 1 ? settings.fullscreenQuality : settings.gridQuality}
                      active={active}
                      showLabel={settings.showLabels}
                      number={page * perPage + idx + 1}
                      stallTimeoutMs={settings.stallTimeoutSec * 1000}
                      hasTVPreferredFocus={screenFocused && idx === preferred}
                      onOpen={openCamera}
                      onFix={fixCamera}
                      mode={liveIds.has(cam.id) ? 'live' : 'snapshot'}
                      motion={!!motion[cam.id]}
                      lastSeenLabel={lastSeenLabel(cam.id)}
                      favorite={settings.favorites.includes(cam.id)}
                      fill={settings.gridFill}
                      snapshotIntervalMs={snapshotEvery}
                      onFocusTile={() => {
                        focusIdx.current = idx;
                        setRecentFocus((m) => (m[0] === cam.id ? m : [cam.id, ...m.filter((x) => x !== cam.id)].slice(0, 16)));
                        if (screenFocused) settleHint();
                      }}
                    />
                  </View>
                ) : (
                  <View key={`empty-${c}`} style={[scrollGrid ? styles.cellScroll : styles.cell, styles.emptyCell]} />
                );
              })}
            </View>
          ))}
        </GridContainer>
      )}
      {showSwitch ? (
        <QuickSwitch
          cameras={allCameras}
          motion={motion}
          favorites={settings.favorites}
          recentIds={recentCameraIds}
          lastSeenLabel={lastSeenLabel}
          onSelect={(cam) => {
            setShowSwitch(false);
            openCamera(cam);
          }}
          onClose={() => setShowSwitch(false)}
        />
      ) : null}
    </View>
  );
}

function EmptyGroup({ onShowAll, onManage }: { onShowAll: () => void; onManage: () => void }) {
  return (
    <View style={styles.emptyGroup}>
      <Icon name="folder-open-outline" size={44} color={colors.textDim} />
      <Text style={styles.emptyGroupTitle}>No cameras in this group</Text>
      <Text style={styles.emptyGroupBody}>Add cameras to it, or switch back to all cameras.</Text>
      <View style={styles.emptyGroupActions}>
        <Button label="Show all cameras" icon="grid" variant="primary" hasTVPreferredFocus onPress={onShowAll} />
        <Button label="Manage groups" icon="folder-cog-outline" onPress={onManage} />
      </View>
    </View>
  );
}

function GridContainer({ scroll, gridKey, children }: { scroll: boolean; gridKey: string; children: React.ReactNode }) {
  if (!scroll) {
    return (
      <View style={styles.grid} key={gridKey}>
        {children}
      </View>
    );
  }
  return (
    <ScrollView key={gridKey} style={styles.flex} contentContainerStyle={styles.gridScroll}>
      {children}
    </ScrollView>
  );
}

function TopBar({
  layout,
  layouts,
  page,
  pages,
  clock24h,
  showSeconds,
  recentMotion,
  onQuickSwitch,
  onLayout,
  onPage,
  onBarFocus,
}: {
  layout: GridLayout;
  layouts: GridLayout[];
  page: number;
  pages: number;
  clock24h: boolean;
  showSeconds: boolean;
  recentMotion: number;
  onQuickSwitch: () => void;
  onLayout: (l: GridLayout) => void;
  onPage: (delta: number) => void;
  onBarFocus: () => void;
}) {
  const now = useNow(showSeconds ? 1000 : 15000);
  const { width } = useWindowDimensions();
  // Phones < 600dp: icons only. Tablets/small screens < 900dp: no button labels. TVs (960dp) and up: full.
  const narrow = width < 600;
  const compact = width < 900;
  const time = formatClock(now, { hour24: clock24h, seconds: showSeconds });
  return (
    <View style={styles.bar}>
      <View style={styles.brand}>
        <Icon name="cctv" size={20} color={colors.teal} />
        {!narrow ? (
          <Text style={styles.brandText}>
            Cam<Text style={{ color: colors.teal }}>Explorer</Text>
          </Text>
        ) : null}
      </View>
      {pages > 1 ? (
        <View style={styles.pager}>
          <Button icon="chevron-left" compact variant="ghost" onPress={() => onPage(-1)} onFocus={onBarFocus} accessibilityLabel="Previous page" />
          <Text style={styles.pagerText}>
            {page + 1} / {pages}
          </Text>
          <Button icon="chevron-right" compact variant="ghost" onPress={() => onPage(1)} onFocus={onBarFocus} accessibilityLabel="Next page" />
        </View>
      ) : (
        <View style={styles.flex} />
      )}
      <View style={styles.barRight}>
        <Button icon="magnify" compact variant="ghost" onPress={onQuickSwitch} onFocus={onBarFocus} accessibilityLabel="Find a camera" />
        <View>
          <Button
            icon="motion-sensor"
            compact
            variant="ghost"
            onPress={() => router.push('/activity')}
            onFocus={onBarFocus}
            accessibilityLabel={recentMotion > 0 ? `Recent activity, ${recentMotion} new` : 'Recent activity'}
          />
          {recentMotion > 0 ? (
            <View style={styles.badge} pointerEvents="none">
              <Text style={styles.badgeText}>{recentMotion > 9 ? '9+' : recentMotion}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.sep} />
        {layouts.map((l) => (
          <Button
            key={l}
            label={compact ? undefined : LAYOUT_LABEL[l]}
            icon={l === 1 ? 'square-outline' : l === 4 ? 'view-grid-outline' : l === 9 ? 'grid' : 'grid-large'}
            compact
            selected={l === layout}
            variant="ghost"
            onPress={() => onLayout(l)}
            onFocus={onBarFocus}
            accessibilityLabel={`Layout ${LAYOUT_LABEL[l]}`}
          />
        ))}
        <View style={styles.sep} />
        <Button icon="cctv" label={compact ? undefined : 'Devices'} compact variant="ghost" onPress={() => router.push('/devices')} onFocus={onBarFocus} accessibilityLabel="Devices" />
        <Button icon="cog-outline" compact variant="ghost" onPress={() => router.push('/settings')} onFocus={onBarFocus} accessibilityLabel="Settings" />
        {!narrow ? <Text style={styles.clock}>{time}</Text> : null}
      </View>
    </View>
  );
}

const GAP = isTV ? 4 : 3;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
  flex: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: isTV ? 28 : space.sm,
    paddingVertical: isTV ? 8 : 4,
    gap: space.md,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  brandText: { color: colors.text, fontSize: type.subtitle, fontWeight: '800', letterSpacing: 0.2 },
  pager: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs },
  pagerText: { color: colors.textDim, fontSize: type.label, fontWeight: '700', minWidth: 44, textAlign: 'center' },
  barRight: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  sep: { width: 1, height: 22, backgroundColor: colors.border, marginHorizontal: space.sm },
  clock: { color: colors.textDim, fontSize: type.label, fontWeight: '600', marginLeft: space.md, minWidth: 48 },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.warn,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: { color: colors.bg, fontSize: 9, fontWeight: '900' },
  groupBar: { paddingHorizontal: isTV ? 24 : space.sm, marginBottom: GAP },
  digits: {
    position: 'absolute',
    top: '40%',
    alignSelf: 'center',
    zIndex: 10,
    backgroundColor: colors.overlay,
    borderRadius: 16,
    paddingHorizontal: 28,
    paddingVertical: 12,
  },
  digitsText: { color: colors.text, fontSize: 56, fontWeight: '800', letterSpacing: 4 },
  motionBar: { flexDirection: 'row', marginHorizontal: isTV ? 28 : space.sm, marginBottom: GAP },
  offline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginHorizontal: isTV ? 28 : space.sm,
    marginBottom: GAP,
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255,181,71,0.1)',
  },
  offlineText: { color: colors.warn, fontSize: type.label },
  grid: { flex: 1, paddingHorizontal: isTV ? 24 : GAP, paddingBottom: isTV ? 16 : GAP, gap: GAP },
  row: { flex: 1, flexDirection: 'row', gap: GAP },
  cell: { flex: 1 },
  gridScroll: { paddingHorizontal: GAP, paddingBottom: GAP, gap: GAP },
  rowScroll: { flexDirection: 'row', gap: GAP },
  cellScroll: { flex: 1, aspectRatio: 16 / 9 },
  emptyCell: { backgroundColor: colors.surface, borderRadius: 6, opacity: 0.4 },
  emptyGroup: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.xxl },
  emptyGroupTitle: { color: colors.text, fontSize: type.subtitle, fontWeight: '700' },
  emptyGroupBody: { color: colors.textDim, fontSize: type.body, textAlign: 'center' },
  emptyGroupActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.md, marginTop: space.sm },
});

/** With "lock the whole app" on, browsing cameras needs the PIN (motion pop-ups still show). */
export default function LiveScreenGated() {
  return (
    <PinGate scope="app">
      <LiveScreen />
    </PinGate>
  );
}
