import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { prettyDate } from '@/lib/dates';
import { usePlan } from '@/state/PlanContext';
import { Heading, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';

const PARTS = ['Kuit', 'Scheen', 'Enkel', 'Knie', 'Heup', 'Rug', 'Voet'];

export default function Feedback() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const { addFeedback } = usePlan();
  const [rpe, setRpe] = useState(5);
  const [fatigue, setFatigue] = useState(3);
  const [pain, setPain] = useState<string[]>([]);
  const [note, setNote] = useState('');

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Heading size={40}>Hoe ging het?</Heading>
        <Text style={s.muted}>{date ? prettyDate(date) : ''}</Text>

        <Text style={s.label}>Inspanning (1 = heel licht, 10 = maximaal)</Text>
        <View style={s.wrap}>{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <Pill key={n} label={String(n)} active={rpe === n} onPress={() => setRpe(n)} style={s.num} />)}</View>

        <Text style={s.label}>Vermoeidheid (1 = fris, 5 = kapot)</Text>
        <View style={s.wrap}>{[1, 2, 3, 4, 5].map((n) => <Pill key={n} label={String(n)} active={fatigue === n} onPress={() => setFatigue(n)} style={s.num} />)}</View>

        <Text style={s.label}>Pijntjes</Text>
        <View style={s.wrap}>{PARTS.map((p) => <Pill key={p} label={p} active={pain.includes(p)} onPress={() => setPain((x) => (x.includes(p) ? x.filter((y) => y !== p) : [...x, p]))} style={{ paddingVertical: 10, paddingHorizontal: 16 }} />)}</View>

        <TextInput value={note} onChangeText={setNote} placeholder="Notitie (optioneel)" placeholderTextColor={colors.muted} multiline style={s.input} />
        <Pill solid label="Opslaan" style={{ marginTop: 16 }} onPress={() => { addFeedback({ date: date ?? '', rpe, fatigue, pain, note }); router.back(); }} />
        <Pill label="Annuleren" style={{ marginTop: 10, borderColor: colors.muted }} onPress={() => router.back()} />
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 15, marginTop: 4 },
  label: { color: colors.text, fontSize: 16, fontWeight: '700', marginTop: 22 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  num: { paddingHorizontal: 0, paddingVertical: 10, width: 52 },
  input: { backgroundColor: colors.card, borderRadius: 16, padding: 14, minHeight: 90, marginTop: 20, color: colors.text, fontSize: 15 },
});
