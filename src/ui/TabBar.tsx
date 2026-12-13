import type { BottomTabBarProps } from 'expo-router/tabs';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { IconName, TabIcon } from './icons';
import { colors, shadow } from './theme';

const ICON: Record<string, IconName> = { index: 'home', week: 'calendar', kaart: 'route', coach: 'coach', progress: 'progress' };
/** Space screens keep free at the bottom so content is never hidden behind the floating bar. */
export const TAB_SPACE = 120;

/** Floating glass bar: round icon buttons, the active tab is a dark pill with its name. */
export function TabBar({ state, descriptors, navigateToTab, insets }: BottomTabBarProps) {
  return (
    <View pointerEvents="box-none" style={[s.wrap, { bottom: Math.max(insets.bottom, 10) + 6 }]}>
      <View style={[s.bar, shadow, Platform.OS === 'web' && ({ backdropFilter: 'blur(18px)', WebkitBackdropFilter: 'blur(18px)' } as object)]}>
        {state.routes.map((r, i) => {
          const on = state.index === i;
          const title = String(descriptors[r.key]?.options.title ?? r.name);
          return (
            <Pressable key={r.key} onPress={() => !on && navigateToTab(r.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={title}
              style={({ pressed }) => [on ? s.active : s.item, pressed && { opacity: 0.75 }]}>
              <TabIcon name={ICON[r.name] ?? 'home'} color={on ? colors.bg : colors.text} size={21} weight={on ? '600' : '500'} />
              {on && <Text style={s.label} numberOfLines={1}>{title}</Text>}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 5, padding: 6, borderRadius: 999, backgroundColor: colors.glass, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  item: { width: 50, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.raised, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  active: { height: 52, borderRadius: 26, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: colors.text },
  label: { color: colors.bg, fontWeight: '600', fontSize: 14.5 },
});
