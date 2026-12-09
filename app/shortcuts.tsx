import { Fragment } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { SHORTCUT_GROUPS, type ShortcutGroup } from '@/core/shortcuts';
import { Card, SectionTitle } from '@/ui/controls';
import { Screen } from '@/ui/Screen';
import { colors, isTV, radius, space, type } from '@/ui/theme';

/** A read-only reference of every remote-control and keyboard shortcut. */
export default function ShortcutsScreen() {
  return (
    <Screen title="Keyboard & remote" subtitle="Every control, for a TV remote and a keyboard">
      {SHORTCUT_GROUPS.map((group) => (
        <Group key={group.title} group={group} />
      ))}
      <Text style={styles.foot}>
        On a phone or tablet, tap the on-screen controls — these shortcuts are for a TV remote (D-pad) or a
        keyboard on the web and desktop apps.
      </Text>
    </Screen>
  );
}

function Group({ group }: { group: ShortcutGroup }) {
  return (
    <>
      <SectionTitle>{group.title}</SectionTitle>
      {group.hint ? <Text style={styles.hint}>{group.hint}</Text> : null}
      <Card style={styles.card}>
        <View style={[styles.row, styles.headerRow]}>
          <Text style={[styles.action, styles.headCell]}>Action</Text>
          <Text style={[styles.keys, styles.headCell]}>Remote</Text>
          <Text style={[styles.keys, styles.headCell]}>Keyboard</Text>
        </View>
        {group.items.map((s) => (
          <Fragment key={s.action}>
            <View style={styles.divider} />
            <View style={styles.row}>
              <Text style={styles.action} numberOfLines={2}>
                {s.action}
              </Text>
              <Text style={styles.keys}>{s.remote || '—'}</Text>
              <Text style={styles.keys}>{s.keyboard || '—'}</Text>
            </View>
          </Fragment>
        ))}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  hint: { color: colors.textDim, fontSize: type.label, marginBottom: space.xs },
  card: { padding: 0, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, paddingVertical: space.sm + 2, gap: space.sm },
  headerRow: { paddingVertical: space.sm },
  headCell: { color: colors.textFaint, fontSize: type.caption, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' },
  divider: { height: 1, backgroundColor: colors.border },
  action: { flex: 1.5, color: colors.text, fontSize: type.label, fontWeight: '600' },
  keys: {
    flex: 1,
    color: colors.textDim,
    fontSize: type.label,
    fontWeight: '700',
    fontFamily: isTV ? undefined : 'monospace',
  },
  foot: { color: colors.textFaint, fontSize: type.caption, lineHeight: 17, marginTop: space.md, borderRadius: radius.sm },
});
