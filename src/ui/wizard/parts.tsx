import { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { copyText, pasteText } from '@/routes/share';
import { Pill } from '@/ui/components';
import { colors } from '@/ui/theme';

/** Open a page in a new tab, so the app (and the step you are on) stays open. */
export const openNew = (url: string) => { if (Platform.OS === 'web') window.open(url, '_blank', 'noopener'); else Linking.openURL(url); };

/** One instruction line with a number. */
export const Do = ({ n, children }: { n?: number | string; children: React.ReactNode }) => (
  <View style={s.do}>
    {n !== undefined && <View style={s.num}><Text style={s.numText}>{n}</Text></View>}
    <Text style={s.doText}>{children}</Text>
  </View>
);

/** A value to fill in elsewhere, with a copy button. */
export function CopyBox({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false);
  return (
    <View style={s.box}>
      <View style={{ flex: 1 }}>
        <Text style={s.boxLabel}>{label}</Text>
        <Text style={s.boxValue} selectable>{value}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Kopieer ${label}`} onPress={async () => { await copyText(label, value); setDone(true); setTimeout(() => setDone(false), 1500); }} style={s.copy}>
        <Text style={s.copyText}>{done ? '✓' : 'Kopieer'}</Text>
      </Pressable>
    </View>
  );
}

/** A field to paste a value into, with a paste button. */
export function PasteField({ label, value, onChange, placeholder, secret }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; secret?: boolean }) {
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={s.boxLabel}>{label}</Text>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 6 }}>
        <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.muted} secureTextEntry={secret} autoCapitalize="none" autoCorrect={false}
          accessibilityLabel={label} style={s.input} />
        {Platform.OS === 'web' && <Pressable accessibilityRole="button" accessibilityLabel={`Plak ${label}`} onPress={async () => { const t = await pasteText(); if (t) onChange(t.trim()); }} style={s.copy}>
          <Text style={s.copyText}>Plak</Text>
        </Pressable>}
      </View>
    </View>
  );
}

export const OpenButton = ({ label, url }: { label: string; url: string }) => <Pill label={`${label} ↗`} style={{ marginTop: 12 }} onPress={() => openNew(url)} />;

const s = StyleSheet.create({
  do: { flexDirection: 'row', gap: 10, marginTop: 10, alignItems: 'flex-start' },
  num: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  numText: { color: colors.onAccent, fontWeight: '900', fontSize: 13 },
  doText: { flex: 1, color: colors.text, fontSize: 16, lineHeight: 22 },
  box: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: 14, padding: 12, marginTop: 8, borderWidth: 1, borderColor: colors.line },
  boxLabel: { color: colors.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  boxValue: { color: colors.text, fontSize: 15, fontWeight: '700', marginTop: 2 },
  copy: { backgroundColor: colors.accent, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9 },
  copyText: { color: colors.onAccent, fontWeight: '800' },
  input: { flex: 1, backgroundColor: colors.card, borderRadius: 14, padding: 12, color: colors.text, fontSize: 16, borderWidth: 1, borderColor: colors.line },
});
