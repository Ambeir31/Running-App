import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feasibility, fmtGoalTime } from '@/domain/fitness';
import { computeProgress } from '@/domain/progress';
import { todayIso } from '@/lib/dates';
import { usePlan } from '@/state/PlanContext';
import { Bars } from '@/ui/charts';
import { Bar, Card, Chip, Heading, Kicker } from '@/ui/components';
import { More } from '@/ui/More';
import { colors, fonts } from '@/ui/theme';

const FEAS = { safe: ['Ruim haalbaar', 'ok'], realistic: ['Realistisch', 'ok'], ambitious: ['Ambitieus', 'warn'], unrealistic: ['Zeer ambitieus', 'warn'] } as const;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Progress at a glance: three key numbers, the predicted time, kilometres and the longest run. */
export default function Progress() {
  const { weeks, logs, goal, fitness, feedback } = usePlan();
  const today = todayIso();
  const p = useMemo(() => computeProgress({ weeks, logs, goal, fitness, today }), [weeks, logs, goal, fitness, today]);
  const km = goal.distanceKm;
  const hasLogs = Object.keys(logs).length > 0;
  const diff = p.targetMin ? p.nowPredMin - p.targetMin : undefined;
  const gain = p.startPredMin - p.nowPredMin;
  const feas = p.targetMin ? FEAS[feasibility(p.targetMin, p.nowPredMin)] : undefined;
  const volume = p.weekly.slice(Math.max(0, p.weekNumber - 7), Math.min(weeks.length, p.weekNumber + 2));
  const runLogs = Object.values(logs).filter((l) => !l.key.endsWith('|strength'));
  const easyDone = runLogs.filter((l) => /\|(easy|long)$/.test(l.key)).reduce((a, l) => a + l.km, 0);
  const allDone = runLogs.reduce((a, l) => a + l.km, 0);
  const recentFb = [...feedback].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const avg = (f: (x: (typeof feedback)[number]) => number) => (recentFb.length ? recentFb.reduce((a, x) => a + f(x), 0) / recentFb.length : 0);
  const nextMile = p.milestones.find((m) => !m.done);

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <Kicker style={{ paddingRight: 104 }}>Week {p.weekNumber} van {p.totalWeeks} · {goal.name}</Kicker>
        <Heading size={46}>Voortgang</Heading>
        <View style={{ marginTop: 10 }}><Bar value={p.timePct} max={1} color={colors.accent} height={10} /></View>
        <Text style={s.cap}>{Math.round(p.timePct * 100)}% van de weg · nog {p.daysLeft} dagen</Text>

        <View style={s.tiles}>
          <Tile label="Trainingen" value={`${p.doneRuns}`} sub={`van ${p.dueRuns}`} />
          <Tile label="Kilometers" value={`${Math.round(p.doneKmToDate)}`} sub={`van ${Math.round(p.plannedKmToDate)}`} />
          <Tile label="Langste" value={`${r1(Math.max(0, p.longestDone))}`} sub={`van ${p.longTarget} km`} />
        </View>
        {!hasLogs && <Text style={[s.cap, { marginTop: 8 }]}>Nog niets gelogd: tik “Gedaan ✓” op Vandaag na een training.</Text>}

        <Card style={{ marginTop: 14 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Kicker>Eindtijd {r1(km)} km</Kicker>
            {feas && <Chip tone={feas[1]} label={feas[0]} />}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <TimeCol label="Nu" value={fmtGoalTime(p.nowPredMin, km)} strong />
            <TimeCol label="Doel" value={p.targetMin ? fmtGoalTime(p.targetMin, km) : '—'} />
          </View>
          {diff !== undefined && <Text style={[s.status, { color: diff <= 0 ? colors.ok : colors.warn }]}>{diff <= 0 ? `✓ ${Math.abs(Math.round(diff))} min onder je doel` : `Nog ${Math.round(diff)} min te winnen`}</Text>}
          <More label="Hoe berekend?" style={{ marginTop: 8 }}>{`Bij de start: ${fmtGoalTime(p.startPredMin, km)}${gain > 0.4 ? ` (al ${Math.round(gain)} min beter)` : ''}. Schatting op basis van je startniveau, je gelogde volume, lange lopen en wedstrijden.`}</More>
        </Card>

        <Card style={{ marginTop: 14 }}>
          <Kicker>Kilometers per week</Kicker>
          <View style={s.legend}>
            <View style={[s.sw, { backgroundColor: colors.accent }]} /><Text style={s.cap}>gedaan</Text>
            <View style={[s.sw, { backgroundColor: colors.cardAlt }]} /><Text style={s.cap}>gepland</Text>
            <View style={[s.sw, { backgroundColor: colors.highlight }]} /><Text style={s.cap}>deze week</Text>
          </View>
          <Bars height={92} data={volume.map((w) => ({ label: String(p.weekly.indexOf(w) + 1), value: w.future ? 0 : w.done, planned: w.planned, highlight: w.current }))} />
        </Card>

        <Card style={{ marginTop: 14 }}>
          <Kicker>Mijlpalen</Kicker>
          <View style={s.miles}>
            {p.milestones.map((m) => (
              <View key={m.label} style={[s.mile, m.done && { backgroundColor: colors.accent, borderColor: colors.accent }]}>
                <Text style={[s.mileTxt, m.done && { color: colors.onAccent }]}>{m.done ? '✓ ' : ''}{m.label}</Text>
              </View>
            ))}
          </View>
          {nextMile && <Text style={[s.cap, { marginTop: 8 }]}>Volgende: {nextMile.label}</Text>}
        </Card>

        <View style={s.tiles}>
          <Tile label="Rustig" value={`${Math.round((allDone > 0 ? easyDone / allDone : p.easyShare) * 100)}%`} sub={allDone > 0 ? 'van je km' : 'gepland'} />
          {recentFb.length > 0 && <Tile label="Inspanning" value={avg((x) => x.rpe).toFixed(1)} sub="op 10" />}
          {recentFb.length > 0 && <Tile label="Vermoeid" value={avg((x) => x.fatigue).toFixed(1)} sub="op 5" warn={avg((x) => x.fatigue) >= 4} />}
        </View>
        <More label="Wat betekenen deze cijfers?" style={{ marginTop: 8 }}>
          {`Richtlijn: ongeveer 80% van je kilometers rustig, de rest pittig.${recentFb.length ? ` Inspanning en vermoeidheid zijn het gemiddelde van je laatste ${recentFb.length} feedbacks${avg((x) => x.fatigue) >= 4 ? ': je lijkt vermoeid, overweeg een rustdag of lichtere week.' : '.'}` : ''}`}
        </More>
      </ScrollView>
    </SafeAreaView>
  );
}

const Tile = ({ label, value, sub, warn }: { label: string; value: string; sub: string; warn?: boolean }) => (
  <View style={s.tile}>
    <Text style={s.tileLabel}>{label}</Text>
    <Text style={[s.tileValue, warn && { color: colors.warn }]}>{value}</Text>
    <Text style={s.tileSub}>{sub}</Text>
  </View>
);

const TimeCol = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <View style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 14, backgroundColor: strong ? colors.accent : colors.card }}>
    <Text style={{ fontSize: 11, fontWeight: '700', color: strong ? 'rgba(255,255,255,0.75)' : colors.muted, textTransform: 'uppercase', letterSpacing: 1 }}>{label}</Text>
    <Text style={{ fontFamily: fonts.italic, fontSize: 34, color: strong ? '#fff' : colors.text }}>{value}</Text>
  </View>
);

const s = StyleSheet.create({
  cap: { color: colors.muted, fontSize: 13, marginTop: 4, fontWeight: '600' },
  tiles: { flexDirection: 'row', gap: 8, marginTop: 14 },
  tile: { flex: 1, backgroundColor: colors.card, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 10, alignItems: 'center' },
  tileLabel: { color: colors.muted, fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.8 },
  tileValue: { fontFamily: fonts.italic, fontSize: 34, color: colors.text, lineHeight: 38 },
  tileSub: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  status: { fontSize: 15, fontWeight: '800', marginTop: 10, textAlign: 'center' },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, marginBottom: 6 },
  sw: { width: 10, height: 10, borderRadius: 3, marginLeft: 4 },
  miles: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  mile: { borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, paddingVertical: 6, paddingHorizontal: 11 },
  mileTxt: { color: colors.text, fontSize: 13, fontWeight: '700' },
});
