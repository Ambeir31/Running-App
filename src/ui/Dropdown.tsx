import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, nested, shadow } from './theme';

/** Compact select: one small button with the current choice, a short list when opened. */
export function Dropdown<T extends string>({ value, options, onChange, a11y }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; a11y?: string }) {
  const [open, setOpen] = useState(false);
  const cur = options.find((o) => o.value === value);
  return (
    <View style={{ zIndex: 20 }}>
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityLabel={a11y ?? 'Weergave kiezen'} accessibilityState={{ expanded: open }} style={s.btn}>
        <Text style={s.btnTxt}>{cur?.label} ▾</Text>
      </Pressable>
      {open && (
        <View style={[s.menu, shadow]} accessibilityRole="menu">
          {options.map((o) => (
            <Pressable key={o.value} accessibilityRole="menuitem" onPress={() => { onChange(o.value); setOpen(false); }} style={({ pressed }) => [s.item, (pressed || o.value === value) && { backgroundColor: colors.card }]}>
              <Text style={[s.itemTxt, o.value === value && { color: colors.accentInk }]}>{o.value === value ? '✓ ' : ''}{o.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  btn: { backgroundColor: colors.surface, borderRadius: 999, paddingVertical: 10, paddingHorizontal: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  btnTxt: { color: colors.text, fontWeight: '600', fontSize: 14 },
  menu: { position: 'absolute', top: 46, right: 0, minWidth: 150, backgroundColor: colors.raised, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, padding: 6 },
  item: { paddingVertical: 11, paddingHorizontal: 14, borderRadius: nested(20, 6) },
  itemTxt: { color: colors.text, fontSize: 15, fontWeight: '500' },
});
