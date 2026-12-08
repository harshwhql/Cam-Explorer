import { router } from 'expo-router';
import { Image, StyleSheet, Text, View } from 'react-native';

import { Button, Icon, type IconName } from '@/ui/controls';
import { colors, radius, space, type } from '@/ui/theme';

const HIGHLIGHTS: { icon: IconName; text: string }[] = [
  { icon: 'grid', text: 'Live grid up to 4×4, full-screen, PTZ and recordings' },
  { icon: 'motion-sensor', text: 'Motion-aware tiles with a local activity history' },
  { icon: 'shield-lock-outline', text: 'LAN-only — no cloud, no account, encrypted passwords' },
];

export function EmptyState() {
  return (
    <View style={styles.root}>
      <View style={styles.hero}>
        <Image source={require('../../assets/splash.png')} style={styles.logo} />
        <Text style={styles.title}>
          Welcome to Cam<Text style={{ color: colors.teal }}>Explorer</Text>
        </Text>
        <Text style={styles.body}>
          A fast, private viewer for your CCTV cameras. Add your CP Plus / Dahua recorder or any RTSP camera —
          everything stays on your home network.
        </Text>
      </View>

      <View style={styles.highlights}>
        {HIGHLIGHTS.map((h) => (
          <View key={h.text} style={styles.highlight}>
            <View style={styles.hIcon}>
              <Icon name={h.icon} size={20} color={colors.teal} />
            </View>
            <Text style={styles.hText}>{h.text}</Text>
          </View>
        ))}
      </View>

      <View style={styles.actions}>
        <Button
          label="Find on my network"
          icon="radar"
          variant="primary"
          hasTVPreferredFocus
          onPress={() => router.push('/devices/scan')}
        />
        <Button label="Add CP Plus / Dahua" icon="cctv" onPress={() => router.push('/devices/edit?kind=dahua')} />
        <Button label="Add RTSP camera" icon="link-variant" onPress={() => router.push('/devices/edit?kind=rtsp')} />
      </View>
      <Button label="Settings" icon="cog-outline" variant="ghost" compact onPress={() => router.push('/settings')} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.xxl,
    gap: space.xl,
  },
  hero: { alignItems: 'center', gap: space.md },
  logo: { width: 104, height: 104 },
  title: { color: colors.text, fontSize: type.hero, fontWeight: '800', textAlign: 'center' },
  body: { color: colors.textDim, fontSize: type.body, textAlign: 'center', maxWidth: 520, lineHeight: 22 },
  highlights: { gap: space.sm, width: '100%', maxWidth: 440 },
  highlight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: space.md,
    paddingVertical: space.sm + 2,
  },
  hIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: 'rgba(46,230,197,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hText: { flex: 1, color: colors.text, fontSize: type.label, lineHeight: 19 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.md },
});
