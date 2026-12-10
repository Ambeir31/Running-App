import React from 'react';
import { Pressable, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { colors, fonts, radius, shadow } from './theme';

export const Heading = ({ children, size = 34, color, italic }: { children: React.ReactNode; size?: number; color?: string; italic?: boolean }) => (
  <Text style={{ fontFamily: italic ? fonts.italic : fonts.heading, fontSize: size, lineHeight: size * 1.05, color: color ?? colors.text, textTransform: 'uppercase', letterSpacing: 0.4 }}>{children}</Text>
);

export const Kicker = ({ children, color, style }: { children: React.ReactNode; color?: string; style?: TextStyle }) => (
  <Text style={[{ color: color ?? colors.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1.1 }, style]}>{children}</Text>
);

export const Card = ({ children, style, dark }: { children: React.ReactNode; style?: ViewStyle; dark?: boolean }) => (
  <View style={[s.card, dark ? { backgroundColor: colors.accent, borderColor: colors.accent } : null, style]}>{children}</View>
);

export const Chip = ({ label, tone = 'light' }: { label: string; tone?: 'light' | 'dark' | 'lime' | 'warn' | 'ok' }) => {
  const bg = tone === 'dark' ? 'rgba(255,255,255,0.14)' : tone === 'lime' ? colors.highlight : tone === 'warn' ? '#FBE9CF' : tone === 'ok' ? '#DDF1E6' : colors.card;
  const fg = tone === 'dark' ? colors.onAccent : tone === 'warn' ? '#7A4500' : tone === 'ok' ? '#17623B' : colors.accent;
  return <View style={{ backgroundColor: bg, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 11, alignSelf: 'flex-start' }}><Text style={{ color: fg, fontSize: 12, fontWeight: '700' }}>{label}</Text></View>;
};

/** Subtly raised button: a darker bottom edge and soft shadow, pressed state sinks 2px. */
export const Pill = ({ label, onPress, active, solid, onDark, light, style, disabled, a11y }: { label: string; onPress?: () => void; active?: boolean; solid?: boolean; onDark?: boolean; light?: boolean; style?: ViewStyle; disabled?: boolean; a11y?: string }) => {
  const filled = active || solid;
  const bg = filled ? colors.accent : light ? colors.onAccent : onDark ? 'rgba(255,255,255,0.10)' : colors.bg;
  const edge = filled ? colors.accentDark : light ? '#B8C7BE' : onDark ? 'rgba(255,255,255,0.28)' : colors.cardAlt;
  const fg = filled ? colors.onAccent : light ? colors.accent : onDark ? colors.onAccent : colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }) => [
        s.pill,
        { backgroundColor: bg, borderColor: onDark && !filled && !light ? 'rgba(255,255,255,0.18)' : filled ? colors.accent : colors.line, borderBottomColor: edge, borderBottomWidth: pressed ? 2 : 4, transform: [{ translateY: pressed ? 2 : 0 }], opacity: disabled ? 0.5 : 1 },
        !pressed && !onDark ? shadow : null,
        style,
      ]}
    >
      <Text style={[s.pillText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
};

/** A tappable overview row: title, current value on one line, chevron. */
export const SettingRow = ({ title, value, onPress }: { title: string; value: string; onPress: () => void }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    style={({ pressed }) => [s.row, { borderBottomWidth: pressed ? 2 : 4, transform: [{ translateY: pressed ? 2 : 0 }] }]}
  >
    <View style={{ flex: 1 }}>
      <Text style={s.rowTitle}>{title}</Text>
      <Text style={s.rowValue} numberOfLines={2}>{value}</Text>
    </View>
    <Text style={s.chev}>›</Text>
  </Pressable>
);

export const Stat = ({ label, value, dark }: { label: string; value: string; dark?: boolean }) => (
  <View style={[s.stat, dark && { backgroundColor: 'rgba(255,255,255,0.10)' }]}>
    <Text style={[s.statLabel, dark && { color: colors.onAccent, opacity: 0.75 }]}>{label}</Text>
    <Text style={[s.statValue, dark && { color: colors.onAccent }]}>{value}</Text>
  </View>
);

export const Bar = ({ value, max = 1, color = colors.accent, track = colors.cardAlt, height = 8 }: { value: number; max?: number; color?: string; track?: string; height?: number }) => (
  <View style={{ height, backgroundColor: track, borderRadius: height, overflow: 'hidden' }}>
    <View style={{ width: `${Math.max(0, Math.min(1, max > 0 ? value / max : 0)) * 100}%`, height, backgroundColor: color, borderRadius: height }} />
  </View>
);

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.bg, borderRadius: radius.card, paddingVertical: 14, paddingHorizontal: 18, borderWidth: 1, borderColor: colors.line, borderBottomColor: colors.cardAlt, marginTop: 10 },
  rowTitle: { color: colors.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  rowValue: { color: colors.text, fontSize: 17, fontWeight: '700', marginTop: 3 },
  chev: { color: colors.muted, fontSize: 30, lineHeight: 30 },
  card: { backgroundColor: colors.bg, borderRadius: radius.card, padding: 18, borderWidth: 1, borderColor: colors.line, ...shadow },
  pill: { borderWidth: 1.5, borderRadius: radius.pill, paddingVertical: 13, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  pillText: { fontSize: 15, fontWeight: '700', letterSpacing: 0.2 },
  stat: { flex: 1, backgroundColor: colors.card, borderRadius: 16, padding: 12, minWidth: '45%' },
  statLabel: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  statValue: { color: colors.text, fontSize: 24, fontFamily: fonts.heading, marginTop: 2 },
});
