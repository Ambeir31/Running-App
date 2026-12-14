import React from 'react';
import { useRemembered } from '@/lib/useRemembered';
import { Pressable, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { colors } from './theme';

/** Hidden extra text: shows a small link, the content only appears when you tap it. */
export function More({ label = 'Lees meer', children, style, onDark }: { label?: string; children: React.ReactNode; style?: ViewStyle; onDark?: boolean }) {
  const [open, setOpen] = useRemembered(`meer:${label}`, false, (v) => typeof v === 'boolean'); // stays open/closed as you left it
  const fg = onDark ? colors.heroMuted : colors.accentInk;
  return (
    <View style={style}>
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={8}>
        <Text style={{ color: fg, fontWeight: '600', fontSize: 14 }}>{open ? 'Minder' : label} {open ? '−' : '+'}</Text>
      </Pressable>
      {open && <View style={{ marginTop: 6 }}>{typeof children === 'string' ? <MoreText onDark={onDark}>{children}</MoreText> : children}</View>}
    </View>
  );
}

export const MoreText = ({ children, onDark, style }: { children: React.ReactNode; onDark?: boolean; style?: TextStyle }) => (
  <Text style={[{ color: onDark ? colors.heroMuted : colors.muted, fontSize: 14, lineHeight: 20 }, style]}>{children}</Text>
);

/** A card-like section that shows only its title and a one-line summary until tapped. */
export function Fold({ title, summary, children, right, initiallyOpen, style }: { title: string; summary?: string; children: React.ReactNode; right?: React.ReactNode; initiallyOpen?: boolean; style?: ViewStyle }) {
  const [open, setOpen] = useRemembered(`blok:${title}`, !!initiallyOpen, (v) => typeof v === 'boolean');
  return (
    <View style={[{ backgroundColor: colors.surface, borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, padding: 18, marginTop: 10 }, style]}>
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {right}
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '500' }}>{title}</Text>
          {summary ? <Text style={{ color: colors.text, fontSize: 17, fontWeight: '600', marginTop: 3, letterSpacing: -0.2 }} numberOfLines={2}>{summary}</Text> : null}
        </View>
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.text, fontSize: 18, fontWeight: '300', lineHeight: 20 }}>{open ? '−' : '+'}</Text></View>
      </Pressable>
      {open && <View style={{ marginTop: 12 }}>{children}</View>}
    </View>
  );
}
