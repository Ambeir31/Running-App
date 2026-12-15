import React from 'react';
import { Pressable, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { TabIcon } from './icons';
import { colors, nested } from './theme';

export type TileTone = 'accent' | 'dark';
const R = 28;
const PAD = 18;

/**
 * The big rounded block from Home, used on every screen: label, a large light number, a short line below,
 * and an arrow when it opens something. Two tiles fit side by side in a <TileGrid>; `full` spans the row.
 */
export function Tile({ children, tone, style, onPress, full, a11y }: { children: React.ReactNode; tone?: TileTone; style?: ViewStyle; onPress?: () => void; full?: boolean; a11y?: string }) {
  const body = [s.tile, full && { flexBasis: '100%' as const, minHeight: 0 }, tone === 'accent' && { backgroundColor: colors.accent, borderColor: 'transparent' }, tone === 'dark' && { backgroundColor: colors.hero, borderColor: colors.heroLine }, style];
  if (!onPress) return <View style={body}>{children}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} style={({ pressed }) => [...body, pressed && { opacity: 0.85 }]}>
      {children}
      <View style={[s.arrow, tone && { backgroundColor: 'rgba(255,255,255,0.16)' }]}>
        <TabIcon name="arrow" color={tone === 'accent' ? colors.onAccent : tone === 'dark' ? colors.onHero : colors.text} size={16} weight="500" />
      </View>
    </Pressable>
  );
}

/** Wrapping two-column grid of tiles. */
export const TileGrid = ({ children, style }: { children: React.ReactNode; style?: ViewStyle }) => <View style={[s.grid, style]}>{children}</View>;

const fg = (tone?: TileTone) => (tone === 'accent' ? colors.onAccent : tone === 'dark' ? colors.onHero : colors.text);
const soft = (tone?: TileTone): TextStyle => (tone === 'accent' ? { color: colors.onAccent, opacity: 0.8 } : tone === 'dark' ? { color: colors.heroMuted } : { color: colors.muted });

export const TileLabel = ({ children, tone }: { children: React.ReactNode; tone?: TileTone }) => <Text style={[s.label, soft(tone)]} numberOfLines={1}>{children}</Text>;
/** Big light number; `unit` is set smaller after it. `size` 'md' for longer values (times, text). */
export const TileValue = ({ children, unit, tone, size = 'lg', color }: { children: React.ReactNode; unit?: string; tone?: TileTone; size?: 'lg' | 'md'; color?: string }) => (
  // Long numbers (e.g. 32.97) step down a size so they never get cut off in a half-width tile.
  <Text style={[size === 'lg' ? s.big : s.value, size === 'lg' && String(children).length > 4 && { fontSize: 34, letterSpacing: -1.2, marginTop: 18 }, { color: color ?? fg(tone) }]} numberOfLines={size === 'lg' ? 1 : 2}>
    {children}{unit ? <Text style={s.unit}> {unit}</Text> : null}
  </Text>
);
export const TileSub = ({ children, tone, color, lines = 2 }: { children: React.ReactNode; tone?: TileTone; color?: string; lines?: number }) => (
  <Text style={[s.sub, soft(tone), color ? { color, opacity: 1 } : null]} numberOfLines={lines}>{children}</Text>
);

/** A settings block: icon, title and the current value, opening its own screen. */
export const SettingTile = ({ icon, title, value, onPress }: { icon: React.ReactNode; title: string; value: string; onPress: () => void }) => (
  <Tile onPress={onPress} a11y={`${title}: ${value}`} style={{ minHeight: 150 }}>
    <TileIcon>{icon}</TileIcon>
    <TileLabel>{title}</TileLabel>
    <Text style={s.setVal} numberOfLines={3}>{value}</Text>
  </Tile>
);

/** Small round icon at the top of a tile. */
export const TileIcon = ({ children, tone }: { children: React.ReactNode; tone?: TileTone }) => (
  <View style={[s.icon, tone && { backgroundColor: 'rgba(255,255,255,0.16)' }]}>{children}</View>
);

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  tile: { flexGrow: 1, flexBasis: '45%', backgroundColor: colors.surface, borderRadius: R, padding: PAD, minHeight: 132, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  arrow: { position: 'absolute', right: nested(R, 17), bottom: nested(R, 17), width: 34, height: 34, borderRadius: 17, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 14, fontWeight: '500' },
  big: { fontSize: 46, fontWeight: '300', letterSpacing: -2, marginTop: 10 },
  value: { fontSize: 24, fontWeight: '400', letterSpacing: -0.6, marginTop: 8 },
  unit: { fontSize: 16, fontWeight: '500', letterSpacing: 0 },
  sub: { fontSize: 13, marginTop: 2, paddingRight: 36 },
  setVal: { color: colors.text, fontSize: 15, fontWeight: '600', marginTop: 3, paddingRight: 30, lineHeight: 20 },
  icon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
});
