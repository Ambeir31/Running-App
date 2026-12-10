import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePlan } from '@/state/PlanContext';
import { Card, Heading, Kicker, Pill } from '@/ui/components';
import { AVATAR_TINTS as TINTS, colors } from '@/ui/theme';


/** Netflix-style: shown at every start when there is more than one profile. Everyone picks their own profile before seeing any plan. */
export default function Profiles() {
  const { profiles, activeId, pickProfile, newProfile, deleteProfile, ready } = usePlan();
  const { beheer, na } = useLocalSearchParams<{ beheer?: string; na?: string }>();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [manage, setManage] = useState(beheer === '1');
  const [toDelete, setToDelete] = useState<string | null>(null);
  const victim = profiles.find((p) => p.id === toDelete);

  const open = (id: string) => { pickProfile(id); router.replace(id === activeId && na && /^\/[a-z]/.test(na) ? (na as never) : '/'); };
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
              <Pressable key={p.id} disabled={!ready} onPress={() => (manage ? setToDelete(p.id) : open(p.id))} style={s.tile} accessibilityRole="button" accessibilityLabel={manage ? `Wis profiel ${p.name}` : `Profiel ${p.name}`}>
                <View style={[s.avatar, { backgroundColor: tint }, p.id === activeId && s.activeRing, manage && { opacity: 0.85 }]}>
                  <Text style={[s.initial, { color: light ? colors.accentDark : '#fff' }]}>{(p.name.trim()[0] ?? '?').toUpperCase()}</Text>
                </View>
                {manage && <View style={s.badge}><Text style={s.badgeX}>×</Text></View>}
                <Text style={s.name} numberOfLines={1}>{p.name}</Text>
              </Pressable>
            );
          })}
          {!manage && <Pressable disabled={!ready} onPress={() => setAdding(true)} style={s.tile} accessibilityRole="button" accessibilityLabel="Profiel toevoegen">
            <View style={[s.avatar, s.addAvatar]}><Text style={[s.initial, { color: colors.muted }]}>+</Text></View>
            <Text style={s.name}>Profiel toevoegen</Text>
          </Pressable>}
        </View>
        {manage && victim && (
          <Card style={{ width: '100%', borderColor: colors.danger, borderWidth: 2 }}>
            <Text style={s.confirm}>‘{victim.name}’ en het schema, de feedback en het logboek van dit profiel definitief wissen?</Text>
            {profiles.length === 1 && <Text style={[s.muted, { textAlign: 'left' }]}>Dit is het laatste profiel: je begint dan met een leeg profiel.</Text>}
            <Pill solid label="Ja, wis" style={{ marginTop: 12 }} onPress={() => { deleteProfile(victim.id); setToDelete(null); }} />
            <Pill label="Annuleren" style={{ marginTop: 8 }} onPress={() => setToDelete(null)} />
          </Card>
        )}
        {manage && !victim && <Text style={s.muted}>Tik op een profiel om het te wissen.</Text>}
        {!adding && (
          <Pressable onPress={() => { setManage(!manage); setToDelete(null); }} accessibilityRole="button" hitSlop={10} style={{ marginTop: 18 }}>
            <Text style={s.link}>{manage ? 'Klaar' : 'Profielen beheren'}</Text>
          </Pressable>
        )}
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
  badge: { position: 'absolute', top: -6, right: 2, width: 30, height: 30, borderRadius: 15, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.bg },
  badgeX: { color: '#fff', fontSize: 20, fontWeight: '800', lineHeight: 22 },
  confirm: { color: colors.text, fontSize: 15, fontWeight: '700', lineHeight: 20 },
  link: { color: colors.accent, fontWeight: '700', fontSize: 15 },
  name: { marginTop: 10, color: colors.text, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  input: { backgroundColor: colors.card, borderRadius: 14, padding: 14, color: colors.text, fontSize: 16, borderWidth: 1, borderColor: colors.line },
});
