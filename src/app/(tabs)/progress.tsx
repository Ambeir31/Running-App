import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feasibility, fmtGoalTime } from '@/domain/fitness';
import { computeProgress } from '@/domain/progress';
import { todayIso } from '@/lib/dates';
import { usePlan } from '@/state/PlanContext';
import { Bars, Ring } from '@/ui/charts';
import { Bar, Card, Chip, Heading, Kicker } from '@/ui/components';
import { colors } from '@/ui/theme';

const FEAS = { safe: ['Ruim haalbaar', 'ok'], realistic: ['Realistisch', 'ok'], ambitious: ['Ambitieus', 'warn'], unrealistic: ['Zeer ambitieus', 'warn'] } as const;

export default function Progress() {
  const { weeks, logs, goal, weeklyKm, longestRunKm, vdot, maxHr, feedback } = usePlan();
  const today = todayIso();
  const p = useMemo(() => computeProgress({ weeks, logs, goal, fitness: { weeklyKm, longestRunKm, vdot, maxHr }, today }), [weeks, logs, goal, weeklyKm, longestRunKm, vdot, maxHr, today]);
  const km = goal.distanceKm;
  const hasLogs = Object.keys(logs).length > 0;
  const diff = p.targetMin ? p.nowPredMin - p.targetMin : undefined;
  const gain = p.startPredMin - p.nowPredMin;
  const feas = p.targetMin ? FEAS[feasibility(p.targetMin, p.nowPredMin)] : undefined;
  const upto = Math.min(weeks.length, p.weekNumber + 2);
  const volume = p.weekly.slice(Math.max(0, p.weekNumber - 7), upto);
  const loggedTypes = Object.values(logs).filter((l) => !l.key.endsWith('|strength'));
  const easyDone = loggedTypes.filter((l) => /\|(easy|long)$/.test(l.key)).reduce((a, l) => a + l.km, 0);
  const allDone = loggedTypes.reduce((a, l) => a + l.km, 0);
  const recentFb = [...feedback].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const avg = (f: (x: (typeof feedback)[number]) => number) => (recentFb.length ? recentFb.reduce((a, x) => a + f(x), 0) / recentFb.length : 0);

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <Kicker style={{ paddingRight: 52 }}>Op weg naar {goal.name}</Kicker>
        <Heading size={46}>Voortgang</Heading>

        <Card dark style={s.hero}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
            <Ring value={p.timePct} size={112} stroke={12} color={colors.highlight} track="rgba(255,255,255,0.18)">
              <Text style={s.ringNum}>{Math.round(p.timePct * 100)}%</Text>
              <Text style={s.ringSub}>van de weg</Text>
            </Ring>
            <View style={{ flex: 1 }}>
              <Text style={s.heroBig}>Week {p.weekNumber} / {p.totalWeeks}</Text>
              <Text style={s.heroText}>nog {p.daysLeft} dagen · {p.weeksLeft} weken</Text>
              <View style={{ marginTop: 8 }}><Chip tone="lime" label={`${p.doneRuns}/${p.dueRuns} trainingen gedaan`} /></View>
            </View>
          </View>
        </Card>

        {!hasLogs && (
          <Card style={{ marginTop: 14 }}>
            <Text style={s.cardTitle}>Begin met loggen</Text>
            <Text style={s.muted}>Tik op Vandaag op “Gedaan ✓” na elke training. Zo vult deze pagina zich: volume, langste loop en je voorspelde eindtijd. Automatisch importeren van Garmin komt later.</Text>
          </Card>
        )}

        <Card style={{ marginTop: 14 }}>
          <Kicker>Voorspelde eindtijd · {Math.round(km * 10) / 10} km</Kicker>
          <View style={s.timeRow}>
            <TimeCol label="Start" value={fmtGoalTime(p.startPredMin, km)} />
            <TimeCol label="Nu" value={fmtGoalTime(p.nowPredMin, km)} strong />
            <TimeCol label="Doel" value={p.targetMin ? fmtGoalTime(p.targetMin, km) : '—'} />
          </View>
          {diff !== undefined && <Text style={s.muted}>{diff <= 0 ? `Je voorspelling ligt ${Math.abs(Math.round(diff))} min onder je streeftijd: op schema.` : `Nog ${Math.round(diff)} min te winnen op je streeftijd.`}{gain > 0.4 ? ` Sinds de start al ${Math.round(gain)} min verbeterd.` : ''}</Text>}
          {feas && <View style={{ marginTop: 10 }}><Chip tone={feas[1]} label={feas[0]} /></View>}
          <Text style={[s.muted, { marginTop: 8 }]}>Schatting op basis van je startniveau, je gelogde volume en lange lopen en eventuele wedstrijden.</Text>
        </Card>

        <Card style={{ marginTop: 14 }}>
          <Kicker style={{ marginBottom: 8 }}>Volume per week · gepland en gedaan (km)</Kicker>
          <Bars height={92} data={volume.map((w) => ({ label: String(p.weekly.indexOf(w) + 1), value: w.future ? 0 : w.done, planned: w.planned, highlight: w.current }))} />
          <Text style={s.muted}>Totaal gedaan {p.doneKmToDate} km van {p.plannedKmToDate} km gepland tot nu.</Text>
        </Card>

        <Card style={{ marginTop: 14 }}>
          <Kicker>Langste duurloop</Kicker>
          <Text style={s.cardTitle}>{Math.round(Math.max(p.longestDone, 0) * 10) / 10} km <Text style={s.muted}>van {p.longTarget} km piek</Text></Text>
          <View style={{ marginTop: 8 }}><Bar value={p.longestDone} max={Math.max(1, p.longTarget)} color={colors.accent} height={12} /></View>
        </Card>

        <Card style={{ marginTop: 14 }}>
          <Kicker>Intensiteit</Kicker>
          <Text style={s.cardTitle}>{Math.round(p.easyShare * 100)}% rustig gepland{allDone > 0 ? ` · ${Math.round((easyDone / allDone) * 100)}% gedaan` : ''}</Text>
          <Text style={s.muted}>Richtlijn: ongeveer 80% van je kilometers rustig, de rest pittig.</Text>
        </Card>

        <Card style={{ marginTop: 14 }}>
          <Kicker style={{ marginBottom: 8 }}>Mijlpalen</Kicker>
          {p.milestones.map((m) => (
            <View key={m.label} style={s.mile}>
              <View style={[s.dot, m.done && { backgroundColor: colors.accent, borderColor: colors.accent }]}>{m.done && <Text style={{ color: '#fff', fontSize: 12, fontWeight: '900' }}>✓</Text>}</View>
              <Text style={[s.mileText, m.done && { color: colors.text, fontWeight: '700' }]}>{m.label}</Text>
            </View>
          ))}
        </Card>

        {recentFb.length > 0 && (
          <Card style={{ marginTop: 14 }}>
            <Kicker>Gevoel (laatste {recentFb.length} feedbacks)</Kicker>
            <Text style={s.cardTitle}>Inspanning {avg((x) => x.rpe).toFixed(1)}/10 · vermoeidheid {avg((x) => x.fatigue).toFixed(1)}/5</Text>
            <Text style={s.muted}>{avg((x) => x.fatigue) >= 4 ? 'Je lijkt vermoeid: overweeg een rustdag of een lichtere week.' : 'Je belasting lijkt draagbaar.'}</Text>
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const TimeCol = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <View style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 14, backgroundColor: strong ? colors.accent : colors.card }}>
    <Text style={{ fontSize: 11, fontWeight: '700', color: strong ? 'rgba(255,255,255,0.75)' : colors.muted, textTransform: 'uppercase', letterSpacing: 1 }}>{label}</Text>
    <Text style={{ fontFamily: 'BarlowCondensed_800ExtraBold_Italic', fontSize: 30, color: strong ? '#fff' : colors.text }}>{value}</Text>
  </View>
);

const s = StyleSheet.create({
  hero: { marginTop: 14, padding: 20, borderBottomWidth: 5, borderBottomColor: colors.accentDark },
  ringNum: { fontFamily: 'BarlowCondensed_800ExtraBold_Italic', fontSize: 32, color: '#fff', lineHeight: 34 },
  ringSub: { fontSize: 10, color: 'rgba(255,255,255,0.75)', fontWeight: '600' },
  heroBig: { fontFamily: 'BarlowCondensed_800ExtraBold_Italic', fontSize: 34, color: '#fff', textTransform: 'uppercase' },
  heroText: { color: 'rgba(255,255,255,0.85)', fontSize: 14, marginTop: 2 },
  cardTitle: { color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 4 },
  muted: { color: colors.muted, fontSize: 13, marginTop: 4, lineHeight: 18, fontWeight: '500' },
  timeRow: { flexDirection: 'row', gap: 8, marginVertical: 10 },
  mile: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.cardAlt, alignItems: 'center', justifyContent: 'center' },
  mileText: { color: colors.muted, fontSize: 15 },
});
