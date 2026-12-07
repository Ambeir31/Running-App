import React from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { colors, fonts, radius } from './theme';

export const Heading = ({ children, size = 34 }: { children: React.ReactNode; size?: number }) => (
  <Text style={{ fontFamily: fonts.heading, fontSize: size, color: colors.text, textTransform: 'uppercase', letterSpacing: 0.5 }}>{children}</Text>
);

export const Card = ({ children, style, dark }: { children: React.ReactNode; style?: ViewStyle; dark?: boolean }) => (
  <View style={[s.card, dark && { backgroundColor: colors.accent }, style]}>{children}</View>
);

export const Pill = ({ label, onPress, active, solid, onDark, light, style }: { label: string; onPress?: () => void; active?: boolean; solid?: boolean; onDark?: boolean; light?: boolean; style?: ViewStyle }) => (
  <Pressable
    onPress={onPress}
    style={[s.pill, (active || solid) && { backgroundColor: colors.accent, borderColor: colors.accent }, onDark && { borderColor: colors.onAccent }, light && { backgroundColor: colors.bg, borderColor: colors.bg }, style]}
    accessibilityRole="button"
  >
    <Text style={[s.pillText, (active || solid) && { color: colors.onAccent }, onDark && { color: colors.onAccent }, light && { color: colors.accent }]}>{label}</Text>
  </Pressable>
);

export const Stat = ({ label, value, dark }: { label: string; value: string; dark?: boolean }) => (
  <View style={[s.stat, dark && { backgroundColor: 'rgba(243,237,227,0.12)' }]}>
    <Text style={[s.statLabel, dark && { color: colors.onAccent, opacity: 0.8 }]}>{label}</Text>
    <Text style={[s.statValue, dark && { color: colors.onAccent }]}>{value}</Text>
  </View>
);

const s = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.card, padding: 20 },
  pill: { borderWidth: 1.5, borderColor: colors.text, borderRadius: radius.pill, paddingVertical: 14, paddingHorizontal: 22, alignItems: 'center', backgroundColor: 'transparent' },
  pillText: { color: colors.text, fontSize: 16, fontWeight: '600' },
  stat: { flex: 1, backgroundColor: colors.cardAlt, borderRadius: 18, padding: 14, minWidth: '45%' },
  statLabel: { color: colors.muted, fontSize: 13 },
  statValue: { color: colors.text, fontSize: 24, fontFamily: fonts.heading, marginTop: 4 },
});
