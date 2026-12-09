import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feasibility, fmtGoalTime, parseTime, realisticTimeMin, vdotFromRace } from '@/domain/fitness';
import { profileFor } from '@/domain/planner';
import { Goal, GOAL_PRESETS, GoalKind } from '@/domain/types';
import { daysUntil, todayIso } from '@/lib/dates';
import { usePlan } from '@/state/PlanContext';
import { Card, Chip, Heading, Kicker, Pill } from '@/ui/components';
import { DateField } from '@/ui/DateField';
import { colors } from '@/ui/theme';

const num = (t: string) => { const n = parseFloat(t.replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const RACES = [{ label: '5 km', km: 5 }, { label: '10 km', km: 10 }, { label: 'Halve', km: 21.0975 }, { label: 'Marathon', km: 42.195 }];
const FEAS = { safe: ['Ruim haalbaar', 'ok'], realistic: ['Realistisch', 'ok'], ambitious: ['Ambitieus', 'warn'], unrealistic: ['Zeer ambitieus', 'warn'] } as const;

/** Estimated fitness when the person has no recent race result (clearly marked as an estimate). */
const estimateVdot = (weeklyKm: number) => Math.max(30, Math.min(46, 30 + weeklyKm * 0.2));

export default function Welcome() {
  const { update, profiles, activeId } = usePlan();
  const today = todayIso();
  const [age, setAge] = useState(''); const [hr, setHr] = useState('');
  const [wk, setWk] = useState(''); const [lr, setLr] = useState(''); const [days, setDays] = useState(4);
  const [rKm, setRKm] = useState<number | null>(null); const [rTime, setRTime] = useState('');
  const [kind, setKind] = useState<GoalKind>('10k'); const [name, setName] = useState('10 km'); const [km, setKm] = useState('10');
  const [date, setDate] = useState(''); const [time, setTime] = useState('');

  const weeklyKm = num(wk); const longest = num(lr); const dist = num(km);
  const raceMin = rKm && rTime ? parseTime(rTime, rKm) : undefined;
  const vdot = raceMin && rKm ? vdotFromRace(rKm * 1000, raceMin) : estimateVdot(weeklyKm);
  const maxHr = num(hr) || (num(age) ? 220 - num(age) : 190);
  const tMin = parseTime(time, dist);
  const real = dist > 0 && weeklyKm > 0 ? realisticTimeMin(vdot, dist, weeklyKm, longest) : 0;
  const feas = tMin && real ? FEAS[feasibility(tMin, real)] : undefined;
  const weeksAvail = date ? Math.floor(daysUntil(date, today) / 7) : 0;
  const need = dist > 0 ? profileFor(dist).minWeeks : 0;

  const problem =
    weeklyKm <= 0 || weeklyKm > 200 ? 'Vul in hoeveel kilometer je nu gemiddeld per week loopt.' :
    longest <= 0 || longest > 100 ? 'Vul je langste recente loop in (km).' :
    hr && (num(hr) < 120 || num(hr) > 230) ? 'Max. hartslag lijkt onwaarschijnlijk (120–230).' :
    rTime && !raceMin ? 'Wedstrijdtijd niet begrepen (bv. 25:30 of 1:45:00).' :
    rTime && !rKm ? 'Kies de afstand van je recente wedstrijd.' :
    !dist || dist < 1 || dist > 120 ? 'Kies een afstand tussen 1 en 120 km.' :
    !date || date <= today ? 'Kies een wedstrijddatum in de toekomst.' :
    time && !tMin ? 'Streeftijd niet begrepen (bv. 3:45 of 45:00).' : '';

  const choose = (k: GoalKind) => {
    const p = GOAL_PRESETS.find((x) => x.kind === k)!;
    setKind(k); setKm(String(Math.round(p.km * 1000) / 1000)); setName(p.label); setTime('');
  };
  const start = () => {
    if (problem) return;
    const goal: Goal = { raceDate: date, distanceKm: dist, kind, name: name.trim() || GOAL_PRESETS.find((x) => x.kind === kind)!.label, targetTimeMin: tMin, sideRaces: [] };
    update({
      goal, goalHistory: [], moves: {}, feedback: [], logs: {}, planStart: today,
      maxHr, weeklyKm, longestRunKm: longest, vdot,
      avail: { runDays: [0, 1, 2, 3, 4, 5, 6], unavailable: [], maxRunDays: days, strengthPerWeek: 2 },
      onboarded: true,
    });
    router.replace('/');
  };

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Kicker>Welkom{profiles.length > 1 ? ` · ${profiles.find((p) => p.id === activeId)?.name}` : ''}</Kicker>
        <Heading size={46}>Jouw schema</Heading>
        <Text style={s.muted}>Vul in wie je nu bent en wat je wil bereiken. Alles blijft op dit toestel en het doel van andere personen verandert niet.</Text>

        <Heading size={28}>1 · Jij nu</Heading>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Label>Kilometer per week</Label><TextInput value={wk} onChangeText={setWk} keyboardType="decimal-pad" placeholder="bv. 25" placeholderTextColor={colors.muted} style={s.input} /></View>
          <View style={{ flex: 1 }}><Label>Langste loop (km)</Label><TextInput value={lr} onChangeText={setLr} keyboardType="decimal-pad" placeholder="bv. 10" placeholderTextColor={colors.muted} style={s.input} /></View>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Label>Max. hartslag (optioneel)</Label><TextInput value={hr} onChangeText={setHr} keyboardType="number-pad" placeholder="gemeten, bv. 190" placeholderTextColor={colors.muted} style={s.input} /></View>
          <View style={{ flex: 1 }}><Label>Of leeftijd</Label><TextInput value={age} onChangeText={setAge} keyboardType="number-pad" placeholder="schat 220 − leeftijd" placeholderTextColor={colors.muted} style={s.input} /></View>
        </View>
        <Text style={s.muted}>Gebruikt voor je hartslagzones: {maxHr} bpm{hr ? '' : ' (schatting)'}.</Text>
        <Label>Loopdagen per week</Label>
        <View style={s.wrap}>{[3, 4, 5].map((n) => <Pill key={n} label={`${n}×`} active={days === n} onPress={() => setDays(n)} />)}</View>

        <Heading size={28}>2 · Recente wedstrijd</Heading>
        <Text style={s.muted}>Optioneel maar nauwkeuriger: een recente wedstrijd of harde proef bepaalt je tempo&apos;s. Zonder resultaat maakt de app een voorzichtige schatting.</Text>
        <View style={s.wrap}>{RACES.map((r) => <Pill key={r.label} label={r.label} active={rKm === r.km} onPress={() => setRKm(rKm === r.km ? null : r.km)} style={{ paddingHorizontal: 14, paddingVertical: 10 }} />)}</View>
        <TextInput value={rTime} onChangeText={setRTime} placeholder="Tijd, bv. 25:30 of 1:45:00" placeholderTextColor={colors.muted} style={s.input} />

        <Heading size={28}>3 · Jouw doel</Heading>
        <View style={s.wrap}>{GOAL_PRESETS.map((p) => <Pill key={p.kind} label={p.label} active={kind === p.kind} onPress={() => choose(p.kind)} style={{ paddingHorizontal: 14, paddingVertical: 10 }} />)}</View>
        <Label>Naam</Label>
        <TextInput value={name} onChangeText={setName} placeholder="bv. Stadsloop" placeholderTextColor={colors.muted} style={s.input} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Label>Afstand (km)</Label><TextInput value={km} onChangeText={setKm} keyboardType="decimal-pad" style={s.input} /></View>
          <View style={{ flex: 1.2 }}><Label>Wedstrijddatum</Label><DateField value={date} onChange={setDate} min={today} /></View>
        </View>
        <Label>Streeftijd (optioneel)</Label>
        <TextInput value={time} onChangeText={setTime} placeholder={dist >= 15 ? 'u:mm, bv. 2:00' : 'mm:ss, bv. 50:00'} placeholderTextColor={colors.muted} style={s.input} />
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
          {real > 0 && <Chip label={`Voorspeld nu ${fmtGoalTime(real, dist)}`} />}
          {feas && <Chip tone={feas[1]} label={feas[0]} />}
          {dist > 0 && date > today && <Chip tone={weeksAvail >= need ? 'light' : 'warn'} label={`${weeksAvail} weken (aanbevolen ≥ ${need})`} />}
        </View>

        {problem ? <Text style={[s.muted, { color: colors.danger, marginTop: 14 }]}>{problem}</Text> : null}
        <Pill solid label="Bouw mijn schema" disabled={!!problem} style={{ marginTop: 16 }} onPress={start} />
        <Card style={{ marginTop: 16 }}>
          <Text style={s.muted}>Dit is een regelgebaseerd schema, geen vervanging van een coach of arts. Twijfel of pijn? Overleg eerst met een professional.</Text>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const Label = ({ children }: { children: string }) => <Text style={s.label}>{children}</Text>;
const s = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 14, marginTop: 4, lineHeight: 19 },
  label: { color: colors.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 14, marginBottom: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 10 },
  input: { backgroundColor: colors.card, borderRadius: 14, padding: 12, color: colors.text, fontSize: 16, borderWidth: 1, borderColor: colors.line },
});
