import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TabIcon } from '@/ui/icons';
import { colors } from '@/ui/theme';

/** Gear next to the profile avatar on every tab: all settings in one place. */
export function SettingsButton() {
  const insets = useSafeAreaInsets();
  return (
    <Pressable onPress={() => router.push('/instellingen')} accessibilityRole="button" accessibilityLabel="Instellingen" style={({ pressed }) => [s.btn, { top: insets.top + 10, transform: [{ translateY: pressed ? 2 : 0 }] }]}>
      <TabIcon name="settings" color={colors.accent} size={22} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  btn: { position: 'absolute', right: 66, width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderBottomWidth: 3, zIndex: 20 },
});
