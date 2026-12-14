import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePlan } from '@/state/PlanContext';
import { TabIcon } from '@/ui/icons';
import { ACCENTS, colors, DEFAULT_ACCENT, ModeChoice, readableOn, SCHEMES } from '@/ui/theme';
import { useTheme } from '@/ui/ThemeContext';
import { Label, st } from './common';

const MODES: { id: ModeChoice; label: string; icon: 'sparkle' | 'sun' | 'moon' }[] = [
  { id: 'auto', label: 'Automatisch', icon: 'sparkle' }, { id: 'light', label: 'Licht', icon: 'sun' }, { id: 'dark', label: 'Donker', icon: 'moon' },
];

/** Light/dark (or follow the phone) and the accent colour, saved per profile. */
export function AppearanceSection() {
  const { appearance, update } = usePlan();
  const { mode } = useTheme();
  const cur = { mode: appearance?.mode ?? 'auto', accent: appearance?.accent ?? DEFAULT_ACCENT, scheme: appearance?.scheme } as { mode: ModeChoice; accent: string; scheme?: string };
  const set = (patch: Partial<typeof cur>) => update({ appearance: { ...cur, ...patch } });
  return (
    <>
      <Text style={st.muted}>Geldt enkel voor dit profiel. Zo ziet iedereen meteen wiens schema openstaat.</Text>
      <Label>Kleurpatroon</Label>
      <View style={s.schemes}>
        <Pressable onPress={() => set({ scheme: undefined })} accessibilityRole="button" accessibilityState={{ selected: !cur.scheme }} style={[s.scheme, !cur.scheme && s.schemeOn]}>
          <View style={s.stripe}>{ACCENTS.slice(0, 4).map((a) => <View key={a.id} style={{ flex: 1, backgroundColor: mode === 'dark' ? a.dark : a.light }} />)}</View>
          <Text style={s.schemeName}>Eigen kleur</Text>
          <Text style={s.schemeParts}>Licht/donker + accent naar keuze</Text>
        </Pressable>
        {SCHEMES.map((x) => {
          const on = cur.scheme === x.id;
          return (
            <Pressable key={x.id} onPress={() => set({ scheme: x.id })} accessibilityRole="button" accessibilityLabel={`Kleurpatroon ${x.name}`} accessibilityState={{ selected: on }} style={[s.scheme, on && s.schemeOn]}>
              {/* the stripe shows the 60 / 30 / 10 split */}
              <View style={s.stripe}>
                <View style={{ flex: 6, backgroundColor: x.main }} /><View style={{ flex: 3, backgroundColor: x.second }} /><View style={{ flex: 1, backgroundColor: x.signal }} />
              </View>
              <Text style={s.schemeName}>{x.name}</Text>
              <Text style={s.schemeParts}>{x.parts.join(' · ')}</Text>
            </Pressable>
          );
        })}
      </View>
      {cur.scheme ? <Text style={[st.muted, { paddingHorizontal: 4 }]}>Een kleurpatroon legt licht/donker en de accentkleur vast. Kies “Eigen kleur” om ze zelf te kiezen.</Text> : <>
      <Label>Weergave</Label>
      <View style={s.seg}>
        {MODES.map((m) => {
          const on = cur.mode === m.id;
          return (
            <Pressable key={m.id} onPress={() => set({ mode: m.id })} accessibilityRole="button" accessibilityState={{ selected: on }} style={[s.segItem, on && s.segOn]}>
              <TabIcon name={m.icon} color={on ? colors.bg : colors.text} size={18} weight="600" />
              <Text style={[s.segTxt, on && { color: colors.bg }]}>{m.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {cur.mode === 'auto' && <Text style={[st.muted, { paddingHorizontal: 4 }]}>Volgt je iPhone: nu {mode === 'dark' ? 'donker' : 'licht'}.</Text>}

      <Label>Accentkleur</Label>
      <View style={s.grid}>
        {ACCENTS.map((a) => {
          const on = cur.accent === a.id;
          const col = mode === 'dark' ? a.dark : a.light;
          return (
            <Pressable key={a.id} onPress={() => set({ accent: a.id })} accessibilityRole="button" accessibilityLabel={`Accentkleur ${a.name}`} accessibilityState={{ selected: on }} style={s.swatchWrap}>
              <View style={[s.ring, on && { borderColor: col }]}>
                <View style={[s.swatch, { backgroundColor: col }]}>{on && <TabIcon name="check" color={readableOn(col)} size={20} stroke={2.4} />}</View>
              </View>
              <Text style={[s.name, on && { color: colors.text, fontWeight: '600' }]}>{a.name}</Text>
            </Pressable>
          );
        })}
      </View>

      </>}

      <Label>Voorbeeld</Label>
      <View style={s.preview}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.muted, fontSize: 13 }}>Deze week</Text>
          <Text style={{ color: colors.text, fontSize: 30, fontWeight: '300', letterSpacing: -1 }}>24<Text style={{ fontSize: 15, fontWeight: '500' }}> / 36 km</Text></Text>
        </View>
        <View style={s.previewBtn}><Text style={{ color: colors.onAccent, fontWeight: '600' }}>Gedaan</Text></View>
      </View>
    </>
  );
}

const s = StyleSheet.create({
  seg: { flexDirection: 'row', gap: 6, backgroundColor: colors.surface, borderRadius: 999, padding: 5, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, marginTop: 8 },
  segItem: { flex: 1, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center', paddingVertical: 11, borderRadius: 999 },
  segOn: { backgroundColor: colors.text },
  segTxt: { color: colors.text, fontWeight: '600', fontSize: 13.5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, marginTop: 10, backgroundColor: colors.surface, borderRadius: 28, paddingVertical: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  swatchWrap: { width: '25%', alignItems: 'center', gap: 6 },
  ring: { width: 56, height: 56, borderRadius: 28, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  name: { color: colors.muted, fontSize: 12.5 },
  schemes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  scheme: { width: '48.5%', flexGrow: 1, backgroundColor: colors.surface, borderRadius: 22, padding: 10, borderWidth: 1.5, borderColor: colors.line },
  schemeOn: { borderColor: colors.accentInk },
  stripe: { flexDirection: 'row', height: 34, borderRadius: 12, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  schemeName: { color: colors.text, fontSize: 15, fontWeight: '600', marginTop: 8, paddingHorizontal: 2 },
  schemeParts: { color: colors.muted, fontSize: 12, marginTop: 1, paddingHorizontal: 2 },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: 28, padding: 18, marginTop: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  previewBtn: { backgroundColor: colors.accent, borderRadius: 999, paddingVertical: 12, paddingHorizontal: 20 },
});
