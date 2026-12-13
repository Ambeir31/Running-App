import React from 'react';
import { Platform, Pressable, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { colors, gradient, radius } from './theme';

/**
 * Page or card title. Sentence case, tight letter spacing. `light` puts a thin lead-in before the bold part,
 * e.g. <Heading light="Goedemorgen,">Sam</Heading>.
 */
export const Heading = ({ children, size = 30, color, light }: { children?: React.ReactNode; size?: number; color?: string; italic?: boolean; light?: string }) => (
  <Text style={{ fontSize: size, lineHeight: Math.round(size * 1.12), color: color ?? colors.text, fontWeight: '700', letterSpacing: size > 24 ? -0.8 : -0.3 }}>
    {light ? <Text style={{ fontWeight: '300' }}>{light}{children ? ' ' : ''}</Text> : null}
    {children}
  </Text>
);

/** Small label above a value or section. */
export const Kicker = ({ children, color, style }: { children: React.ReactNode; color?: string; style?: TextStyle }) => (
  <Text style={[{ color: color ?? colors.muted, fontSize: 13, fontWeight: '500', letterSpacing: 0.1 }, style]}>{children}</Text>
);

/** Rounded block with a hairline edge. `dark` is the deep hero surface. */
export const Card = ({ children, style, dark }: { children: React.ReactNode; style?: ViewStyle; dark?: boolean }) => (
  <View style={[s.card, dark ? { backgroundColor: colors.hero, borderColor: colors.heroLine } : null, style]}>{children}</View>
);

export const Chip = ({ label, tone = 'light' }: { label: string; tone?: 'light' | 'dark' | 'lime' | 'warn' | 'ok' | 'accent' }) => {
  const bg = tone === 'dark' ? colors.heroFill : tone === 'lime' ? colors.highlight : tone === 'warn' ? colors.warnSoft : tone === 'ok' ? colors.okSoft : tone === 'accent' ? colors.accentTint : colors.card;
  const fg = tone === 'dark' ? colors.onHero : tone === 'lime' ? colors.onHighlight : tone === 'warn' ? colors.warnText : tone === 'ok' ? colors.okText : tone === 'accent' ? colors.accent : colors.text;
  return (
    <View style={{ backgroundColor: bg, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12, alignSelf: 'flex-start', borderWidth: tone === 'dark' ? StyleSheet.hairlineWidth : 0, borderColor: colors.heroLine }}>
      <Text style={{ color: fg, fontSize: 12.5, fontWeight: '600' }}>{label}</Text>
    </View>
  );
};

/** Rounded button with a fine edge. `solid` = accent, `light` = white on a dark surface, `onDark` = glass on a dark surface. */
export const Pill = ({ label, onPress, active, solid, onDark, light, style, disabled, a11y }: { label: string; onPress?: () => void; active?: boolean; solid?: boolean; onDark?: boolean; light?: boolean; style?: ViewStyle; disabled?: boolean; a11y?: string }) => {
  const filled = active || solid;
  const bg = filled ? colors.accent : light ? colors.onHero : onDark ? colors.heroFill : colors.surface;
  const fg = filled ? colors.onAccent : light ? '#101815' : onDark ? colors.onHero : colors.text;
  const edge = filled || light ? 'transparent' : onDark ? colors.heroLine : colors.line;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected: !!active, disabled: !!disabled }}
      style={({ pressed }) => [s.pill, { backgroundColor: bg, borderColor: edge, opacity: disabled ? 0.45 : pressed ? 0.7 : 1 }, style]}
    >
      <Text style={[s.pillText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
};

/** A tappable overview row: title, current value on one line, chevron. */
export const SettingRow = ({ title, value, onPress, icon }: { title: string; value: string; onPress: () => void; icon?: React.ReactNode }) => (
  <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}>
    {icon ? <View style={s.rowIcon}>{icon}</View> : null}
    <View style={{ flex: 1 }}>
      <Text style={s.rowTitle}>{title}</Text>
      <Text style={s.rowValue} numberOfLines={2}>{value}</Text>
    </View>
    <Text style={s.chev}>›</Text>
  </Pressable>
);

export const Stat = ({ label, value, dark }: { label: string; value: string; dark?: boolean }) => (
  <View style={[s.stat, dark && { backgroundColor: colors.heroFill }]}>
    <Text style={[s.statLabel, dark && { color: colors.heroMuted }]}>{label}</Text>
    <Text style={[s.statValue, dark && { color: colors.onHero }]}>{value}</Text>
  </View>
);

export const Bar = ({ value, max = 1, color = colors.accent, track = colors.card, height = 6 }: { value: number; max?: number; color?: string; track?: string; height?: number }) => (
  <View style={{ height, backgroundColor: track, borderRadius: height, overflow: 'hidden' }}>
    <View style={[{ width: `${Math.max(0, Math.min(1, max > 0 ? value / max : 0)) * 100}%`, height, backgroundColor: color, borderRadius: height },
      // Web: a soft sheen from a lighter tint to the colour, interpolated in OKLCH so it never turns grey.
      Platform.OS === 'web' ? ({ backgroundImage: gradient(90, `color-mix(in oklch, ${color}, white 35%)`, color) } as object) : null]} />
  </View>
);

/** Round icon button (back, close, settings). */
export const IconButton = ({ children, onPress, a11y, style, dark }: { children: React.ReactNode; onPress: () => void; a11y: string; style?: ViewStyle; dark?: boolean }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} hitSlop={6}
    style={({ pressed }) => [s.iconBtn, dark && { backgroundColor: colors.heroFill, borderColor: colors.heroLine }, pressed && { opacity: 0.7 }, style]}>
    {children}
  </Pressable>
);

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, marginTop: 8 },
  rowIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { color: colors.muted, fontSize: 13, fontWeight: '500' },
  rowValue: { color: colors.text, fontSize: 16, fontWeight: '600', marginTop: 2 },
  chev: { color: colors.muted, fontSize: 26, lineHeight: 28, fontWeight: '300' },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  pill: { borderWidth: 1, borderRadius: radius.pill, paddingVertical: 13, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  pillText: { fontSize: 15, fontWeight: '600' },
  stat: { flex: 1, backgroundColor: colors.card, borderRadius: 18, padding: 12, minWidth: '45%' },
  statLabel: { color: colors.muted, fontSize: 12, fontWeight: '500' },
  statValue: { color: colors.text, fontSize: 22, fontWeight: '600', marginTop: 2, letterSpacing: -0.4 },
  iconBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
});
