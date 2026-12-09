import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePlan } from '@/state/PlanContext';
import { Heading, Kicker, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';

const TINTS = ['#0F3D2E', '#1E5A44', '#C8F53C', '#2E8B57', '#082A1E', '#5E6C65'];

/** Netflix-style: shown at every start. Everyone picks their own profile before seeing any plan. */
export default function Profiles() {
  const { profiles, activeId, pickProfile, newProfile, ready } = usePlan();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');

  const open = (id: string) => { pickProfile(id); router.replace('/'); };
  const create = () => { newProfile(name); router.replace('/welcome'); };

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{ padding: 22, paddingBottom: 60, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
        <Kicker>Running coach</Kicker>
        <Heading size={46}>Wie loopt er?</Heading>
        <Text style={s.muted}>Elk profiel heeft een eigen schema, doel en gegevens.</Text>
        <View style={s.grid}>
          {profiles.map((p, i) => {
            const tint = TINTS[i % TINTS.length];
            const light = tint === '#C8F53C';
            return (
              <Pressable key={p.id} disabled={!ready} onPress={() => open(p.id)} style={s.tile} accessibilityRole="button" accessibilityLabel={`Profiel ${p.name}`}>
                <View style={[s.avatar, { backgroundColor: tint }, p.id === activeId && s.activeRing]}>
                  <Text style={[s.initial, { color: light ? colors.accentDark : '#fff' }]}>{(p.name.trim()[0] ?? '?').toUpperCase()}</Text>
                </View>
                <Text style={s.name} numberOfLines={1}>{p.name}</Text>
              </Pressable>
            );
          })}
          <Pressable disabled={!ready} onPress={() => setAdding(true)} style={s.tile} accessibilityRole="button" accessibilityLabel="Profiel toevoegen">
            <View style={[s.avatar, s.addAvatar]}><Text style={[s.initial, { color: colors.muted }]}>+</Text></View>
            <Text style={s.name}>Profiel toevoegen</Text>
          </Pressable>
        </View>
        {adding && (
          <View style={{ width: '100%', marginTop: 8 }}>
            <TextInput value={name} onChangeText={setName} autoFocus placeholder="Naam, bv. Sam" placeholderTextColor={colors.muted} style={s.input} onSubmitEditing={create} />
            <Pill solid label="Maak profiel" style={{ marginTop: 12 }} onPress={create} />
            <Pill label="Annuleren" style={{ marginTop: 8 }} onPress={() => { setAdding(false); setName(''); }} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 14, marginTop: 6, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 22, marginTop: 30, marginBottom: 20 },
  tile: { width: 120, alignItems: 'center' },
  avatar: { width: 104, height: 104, borderRadius: 26, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 5, borderBottomColor: 'rgba(0,0,0,0.25)' },
  activeRing: { borderWidth: 3, borderColor: colors.highlight },
  addAvatar: { backgroundColor: colors.card, borderBottomColor: colors.line, borderWidth: 1, borderColor: colors.line },
  initial: { fontSize: 52, fontFamily: 'BarlowCondensed_800ExtraBold_Italic' },
  name: { marginTop: 10, color: colors.text, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  input: { backgroundColor: colors.card, borderRadius: 14, padding: 14, color: colors.text, fontSize: 16, borderWidth: 1, borderColor: colors.line },
});
