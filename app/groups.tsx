import { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { addGroup, canMoveGroup, clampActiveGroup, groupById, MAX_GROUPS, moveGroup, removeGroup, renameGroup, toggleCameraInGroup } from '@/core/groups';
import { filterCameras } from '@/core/search';
import { useCameras } from '@/hooks/useCameras';
import { useAppStore } from '@/storage/store';
import { PinGate } from '@/components/PinGate';
import { Focusable } from '@/ui/Focusable';
import { Button, Chip, ChipRow, Icon, SearchField, SectionTitle, TextField } from '@/ui/controls';
import { Screen } from '@/ui/Screen';
import { colors, radius, space, type } from '@/ui/theme';

function GroupsScreen() {
  const { cameras } = useCameras();
  const groups = useAppStore((s) => s.settings.groups);
  const activeGroup = useAppStore((s) => s.settings.activeGroup);
  const update = useAppStore((s) => s.updateSettings);

  const [selectedId, setSelectedId] = useState<string | null>(groups[0]?.id ?? null);
  const [query, setQuery] = useState('');
  const selected = groupById(groups, selectedId) ?? groups[0];

  // A search box earns its place only once the list is long enough to scroll past.
  const showSearch = cameras.length > 8;
  const shown = useMemo(() => filterCameras(cameras, showSearch ? query : ''), [cameras, query, showSearch]);

  const commit = (next: typeof groups) => update({ groups: next, activeGroup: clampActiveGroup(next, activeGroup) });

  const create = () => {
    if (groups.length >= MAX_GROUPS) return;
    const next = addGroup(groups, `Group ${groups.length + 1}`);
    const created = next[next.length - 1]!;
    commit(next);
    setSelectedId(created.id);
  };

  const confirmDelete = (id: string, name: string) =>
    Alert.alert('Delete group?', `“${name}” will be removed. Your cameras are not affected.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          const next = removeGroup(groups, id);
          commit(next);
          setSelectedId(next[0]?.id ?? null);
        },
      },
    ]);

  const memberIds = useMemo(() => new Set(selected?.cameraIds ?? []), [selected]);

  return (
    <Screen title="Camera groups" subtitle="Organise cameras, then filter the live grid by group">
      {cameras.length === 0 ? <Text style={styles.hint}>Add a recorder or camera first.</Text> : null}

      <ChipRow>
        {groups.map((g, i) => (
          <Chip
            key={g.id}
            label={g.name}
            icon="folder-outline"
            selected={g.id === selected?.id}
            hasTVPreferredFocus={i === 0}
            onPress={() => setSelectedId(g.id)}
          />
        ))}
        {groups.length < MAX_GROUPS ? (
          <Chip label="New group" icon="plus" hasTVPreferredFocus={groups.length === 0} onPress={create} accessibilityLabel="Create group" />
        ) : null}
      </ChipRow>

      {selected ? (
        <>
          <View style={styles.editRow}>
            <TextField
              label="Group name"
              value={selected.name}
              onChangeText={(name) => commit(renameGroup(groups, selected.id, name))}
              maxLength={32}
              style={styles.nameField}
            />
            {groups.length > 1 ? (
              <>
                <Button
                  icon="chevron-up"
                  compact
                  variant="ghost"
                  disabled={!canMoveGroup(groups, selected.id, -1)}
                  onPress={() => commit(moveGroup(groups, selected.id, -1))}
                  accessibilityLabel={`Move ${selected.name} earlier`}
                />
                <Button
                  icon="chevron-down"
                  compact
                  variant="ghost"
                  disabled={!canMoveGroup(groups, selected.id, 1)}
                  onPress={() => commit(moveGroup(groups, selected.id, 1))}
                  accessibilityLabel={`Move ${selected.name} later`}
                />
              </>
            ) : null}
            <Button
              icon="trash-can-outline"
              label="Delete"
              variant="danger"
              onPress={() => confirmDelete(selected.id, selected.name)}
            />
          </View>

          <SectionTitle>
            Cameras · {memberIds.size} selected
          </SectionTitle>
          {showSearch ? (
            <SearchField
              value={query}
              onChangeText={setQuery}
              placeholder="Find a camera or recorder"
              accessibilityLabel="Find a camera"
              style={styles.search}
            />
          ) : null}
          {shown.length === 0 ? (
            <Text style={styles.hint}>No camera matches “{query}”.</Text>
          ) : null}
          {shown.map((cam) => {
            const inGroup = memberIds.has(cam.id);
            return (
              <Focusable
                key={cam.id}
                testID={`group-cam-${cam.id}`}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: inGroup }}
                accessibilityLabel={`${cam.name}${inGroup ? ', in group' : ''}`}
                onPress={() => commit(toggleCameraInGroup(groups, selected.id, cam.id))}
                lift={1.02}
                style={(focused) => [styles.camRow, focused && styles.camRowFocused]}
              >
                {(focused) => (
                  <>
                    <View style={[styles.check, inGroup && styles.checkOn, focused && styles.checkFocused]}>
                      {inGroup ? <Icon name="check" size={16} color={focused ? colors.focus : colors.bg} /> : null}
                    </View>
                    <View style={styles.camText}>
                      <Text numberOfLines={1} style={[styles.camName, focused && styles.textFocused]}>
                        {cam.name}
                      </Text>
                      <Text numberOfLines={1} style={[styles.camSub, focused && styles.subFocused]}>
                        {cam.deviceName} · channel {cam.channel}
                      </Text>
                    </View>
                  </>
                )}
              </Focusable>
            );
          })}
        </>
      ) : (
        <View style={styles.emptyWrap}>
          <Text style={styles.hint}>
            No groups yet. Create one (for example “Perimeter” or “Downstairs”), then add cameras to it. A group
            chip appears on the live grid so you can switch views in one tap.
          </Text>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hint: { color: colors.textDim, fontSize: type.body, lineHeight: 21 },
  search: { marginBottom: space.sm },
  emptyWrap: { marginTop: space.sm },
  editRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, marginTop: space.sm },
  nameField: { flex: 1 },
  camRow: {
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
  camRowFocused: { backgroundColor: colors.focus, borderColor: colors.focus },
  check: {
    width: 26,
    height: 26,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  checkFocused: { borderColor: colors.bg },
  camText: { flex: 1, gap: 2 },
  camName: { color: colors.text, fontSize: type.body, fontWeight: '600' },
  camSub: { color: colors.textDim, fontSize: type.label },
  textFocused: { color: colors.bg },
  subFocused: { color: '#3A4554' },
});

/** Locked behind the app PIN when one is set (it changes configuration). */
export default function GroupsScreenGated() {
  return (
    <PinGate scope="settings">
      <GroupsScreen />
    </PinGate>
  );
}
