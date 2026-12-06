import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fmtTime, predictTimeMin, realisticMarathonMin } from '@/domain/fitness';
import { hrZones } from '@/domain/hrzones';
import { weekdayShort } from '@/lib/dates';
import { usePlan } from '@/state/PlanContext';
import { Card, Heading, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first

export default function GoalScreen() {
  const { goal, avail, maxHr, vdot, weeklyKm, longestRunKm, update } = usePlan();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const zones = hrZones(maxHr);
  const toggleDay = (d: number) => {
    const has = avail.runDays.includes(d);
    if (has && avail.runDays.length <= 1) return;
    update({ avail: { ...avail, runDays: has ? avail.runDays.filter((x) => x !== d) : [...avail.runDays, d] } });
  };
  const addVacation = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || to < from) return;
    update({ avail: { ...avail, unavailable: [...avail.unavailable, { from, to }] } });
    setFrom(''); setTo('');
  };

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Heading size={44}>Doel</Heading>
        <Card dark style={{ marginTop: 14 }}>
          <Text style={s.onDark}>{goal.name}</Text>
          <Text style={s.bigDark}>{goal.targetTimeMin ? fmtTime(goal.targetTimeMin) : '—'}</Text>
          <Text style={s.onDark}>Berekend potentieel: {fmtTime(realisticMarathonMin(vdot, weeklyKm, longestRunKm))} (zuiver {fmtTime(predictTimeMin(vdot, 42195))})</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <Pill label="−5 min" onDark style={{ flex: 1 }} onPress={() => update({ goal: { ...goal, targetTimeMin: (goal.targetTimeMin ?? 225) - 5 } })} />
            <Pill label="+5 min" onDark style={{ flex: 1 }} onPress={() => update({ goal: { ...goal, targetTimeMin: (goal.targetTimeMin ?? 225) + 5 } })} />
          </View>
        </Card>

        <Heading size={28}>Loopdagen</Heading>
        <Text style={s.muted}>Tik de dagen aan waarop je kan lopen. Het schema kiest er maximaal {avail.maxRunDays}.</Text>
        <View style={s.wrap}>
          {ORDER.map((d) => <Pill key={d} label={weekdayShort(d)} active={avail.runDays.includes(d)} onPress={() => toggleDay(d)} style={{ paddingHorizontal: 16, paddingVertical: 12 }} />)}
        </View>
        <View style={s.wrap}>
          {[3, 4, 5].map((n) => <Pill key={n} label={`${n}× per week`} active={avail.maxRunDays === n} onPress={() => update({ avail: { ...avail, maxRunDays: n } })} />)}
        </View>

        <Heading size={28}>Krachttraining</Heading>
        <View style={s.wrap}>
          {[2, 3].map((n) => <Pill key={n} label={`${n}× per week`} active={avail.strengthPerWeek === n} onPress={() => update({ avail: { ...avail, strengthPerWeek: n } })} />)}
        </View>

        <Heading size={28}>Vrij / vakantie</Heading>
        <Text style={s.muted}>Geen training in deze periodes (ook Kerst en Nieuwjaar).</Text>
        {avail.unavailable.map((r, i) => (
          <Card key={i} style={{ marginTop: 8, paddingVertical: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: colors.text }}>{r.from} → {r.to}</Text>
            <Text style={{ color: colors.danger, fontWeight: '700' }} onPress={() => update({ avail: { ...avail, unavailable: avail.unavailable.filter((_, j) => j !== i) } })}>Verwijder</Text>
          </Card>
        ))}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <TextInput value={from} onChangeText={setFrom} placeholder="van JJJJ-MM-DD" placeholderTextColor={colors.muted} style={s.input} />
          <TextInput value={to} onChangeText={setTo} placeholder="tot JJJJ-MM-DD" placeholderTextColor={colors.muted} style={s.input} />
        </View>
        <Pill label="Periode toevoegen" style={{ marginTop: 10 }} onPress={addVacation} />

        <Heading size={28}>Conditie</Heading>
        <Card style={{ marginTop: 8 }}>
          <Text style={s.line}>Conditiescore (VDOT): {vdot.toFixed(1)}</Text>
          <Text style={s.line}>Max. hartslag: {maxHr} bpm</Text>
          <Text style={s.line}>Rustig = zone 2: {zones.z2[0]}–{zones.z2[1]} bpm</Text>
          <Text style={s.line}>Weekvolume nu: {weeklyKm} km · langste loop {longestRunKm} km</Text>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  onDark: { color: colors.onAccent, opacity: 0.85, fontSize: 15 },
  bigDark: { color: colors.onAccent, fontSize: 64, fontFamily: 'BarlowCondensed_700Bold' },
  muted: { color: colors.muted, fontSize: 15, marginTop: 4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 10 },
  input: { flex: 1, backgroundColor: colors.card, borderRadius: 14, padding: 12, color: colors.text, fontSize: 15 },
  line: { color: colors.text, fontSize: 16, marginVertical: 3 },
});
