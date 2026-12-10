import React, { useState } from 'react';
import { Pressable, Text, TextStyle, View, ViewStyle } from 'react-native';
import { colors } from './theme';

/** Hidden extra text: shows a small link, the content only appears when you tap it. */
export function More({ label = 'Lees meer', children, style, onDark }: { label?: string; children: React.ReactNode; style?: ViewStyle; onDark?: boolean }) {
  const [open, setOpen] = useState(false);
  const fg = onDark ? 'rgba(255,255,255,0.85)' : colors.accent;
  return (
    <View style={style}>
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={8}>
        <Text style={{ color: fg, fontWeight: '800', fontSize: 13 }}>{open ? '▴ Minder' : `▾ ${label}`}</Text>
      </Pressable>
      {open && <View style={{ marginTop: 6 }}>{typeof children === 'string' ? <MoreText onDark={onDark}>{children}</MoreText> : children}</View>}
    </View>
  );
}

export const MoreText = ({ children, onDark, style }: { children: React.ReactNode; onDark?: boolean; style?: TextStyle }) => (
  <Text style={[{ color: onDark ? 'rgba(255,255,255,0.85)' : colors.muted, fontSize: 14, lineHeight: 20 }, style]}>{children}</Text>
);

/** A card-like section that shows only its title and a one-line summary until tapped. */
export function Fold({ title, summary, children, right, initiallyOpen, style }: { title: string; summary?: string; children: React.ReactNode; right?: React.ReactNode; initiallyOpen?: boolean; style?: ViewStyle }) {
  const [open, setOpen] = useState(!!initiallyOpen);
  return (
    <View style={[{ backgroundColor: colors.bg, borderRadius: 22, borderWidth: 1, borderColor: colors.line, borderBottomWidth: 4, borderBottomColor: colors.cardAlt, padding: 16, marginTop: 12 }, style]}>
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {right}
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1.1 }}>{title}</Text>
          {summary ? <Text style={{ color: colors.text, fontSize: 17, fontWeight: '800', marginTop: 2 }} numberOfLines={2}>{summary}</Text> : null}
        </View>
        <Text style={{ color: colors.muted, fontSize: 18 }}>{open ? '▴' : '▾'}</Text>
      </Pressable>
      {open && <View style={{ marginTop: 12 }}>{children}</View>}
    </View>
  );
}
