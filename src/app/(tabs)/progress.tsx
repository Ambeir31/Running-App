import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feasibility, fmtGoalTime } from '@/domain/fitness';
import { computeProgress } from '@/domain/progress';
import { prettyDate, todayIso } from '@/lib/dates';
import { usePlan } from '@/state/PlanContext';
import { Bars, Ring } from '@/ui/charts';
import { Card, Chip, Heading, Kicker } from '@/ui/components';
import { TabIcon } from '@/ui/icons';
import { More } from '@/ui/More';
import { TAB_SPACE } from '@/ui/TabBar';
import { colors } from '@/ui/theme';

const FEAS = { safe: ['Ruim haalbaar', 'ok'], realistic: ['Realistisch', 'ok'], ambitious: ['Ambitieus', 'warn'], unrealistic: ['Zeer ambitieus', 'warn'] } as const;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Your goal and how far along you are: key numbers, predicted time, kilometres and milestones. */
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
  const target = goal.kind === 'start' ? '30 min lopen' : goal.targetTimeMin ? fmtGoalTime(goal.targetTimeMin, km) : goal.ambition === 'finish' ? 'Uitlopen' : 'Geen streeftijd';

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: TAB_SPACE }} showsVerticalScrollIndicator={false}>
        <View style={{ paddingRight: 100, minHeight: 50 }}>
          <Kicker>Week {p.weekNumber} van {p.totalWeeks}</Kicker>
          <Heading size={30} light="Jouw">voortgang</Heading>
        </View>

        {/* Goal */}
        <Pressable onPress={() => router.push('/settings/doel')} accessibilityRole="button" accessibilityLabel="Doel aanpassen" style={({ pressed }) => [s.hero, pressed && { opacity: 0.9 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
            <Ring value={p.timePct} size={104} stroke={8} color={colors.highlight} track={colors.heroFill}>
              <Text style={s.ringNum}>{p.daysLeft}</Text>
              <Text style={s.ringSub}>dagen</Text>
            </Ring>
            <View style={{ flex: 1 }}>
              <Text style={s.heroMuted}>{goal.name}</Text>
              <Text style={s.heroBig}>{target}</Text>
              <Text style={s.heroMuted}>{r1(km)} km · {prettyDate(goal.raceDate)}</Text>
            </View>
          </View>
          <View style={s.heroFoot}>
            <Text style={s.heroMuted}>{Math.round(p.timePct * 100)}% van de weg afgelegd</Text>
            <View style={s.edit}><Text style={{ color: colors.onHero, fontSize: 13, fontWeight: '600' }}>Doel aanpassen</Text><TabIcon name="chevron" color={colors.onHero} size={14} weight="600" /></View>
          </View>
        </Pressable>

        <View style={s.tiles}>
          <Tile label="Trainingen" value={`${p.doneRuns}`} sub={`van ${p.dueRuns}`} />
          <Tile label="Kilometers" value={`${Math.round(p.doneKmToDate)}`} sub={`van ${Math.round(p.plannedKmToDate)}`} />
          <Tile label="Langste" value={`${r1(Math.max(0, p.longestDone))}`} sub={`van ${p.longTarget} km`} />
        </View>
        {!hasLogs && <Text style={[s.cap, { marginTop: 10, textAlign: 'center' }]}>Nog niets gelogd: tik “Gedaan? Log het” op Home na een training.</Text>}

        <Card style={{ marginTop: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Kicker>Eindtijd {r1(km)} km</Kicker>
            {feas && <Chip tone={feas[1]} label={feas[0]} />}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <TimeCol label="Nu voorspeld" value={fmtGoalTime(p.nowPredMin, km)} strong />
            <TimeCol label="Doel" value={p.targetMin ? fmtGoalTime(p.targetMin, km) : '—'} />
          </View>
          {diff !== undefined && <Text style={[s.status, { color: diff <= 0 ? colors.ok : colors.warn }]}>{diff <= 0 ? `${Math.abs(Math.round(diff))} min sneller dan je doel` : `Nog ${Math.round(diff)} min te winnen`}</Text>}
          <More label="Hoe berekend?" style={{ marginTop: 10 }}>{`Bij de start: ${fmtGoalTime(p.startPredMin, km)}${gain > 0.4 ? ` (al ${Math.round(gain)} min beter)` : ''}. Schatting op basis van je startniveau, je gelogde volume, lange lopen en wedstrijden.`}</More>
        </Card>

        <Card style={{ marginTop: 10 }}>
          <Kicker>Kilometers per week</Kicker>
          <View style={s.legend}>
            <View style={[s.sw, { backgroundColor: colors.accent }]} /><Text style={s.cap}>gedaan</Text>
            <View style={[s.sw, { backgroundColor: colors.card }]} /><Text style={s.cap}>gepland</Text>
            <View style={[s.sw, { backgroundColor: colors.highlight }]} /><Text style={s.cap}>deze week</Text>
          </View>
          <Bars height={110} data={volume.map((w) => ({ label: String(p.weekly.indexOf(w) + 1), value: w.future ? 0 : w.done, planned: w.planned, highlight: w.current }))} />
        </Card>

        <Card style={{ marginTop: 10 }}>
          <Kicker>Mijlpalen</Kicker>
          <View style={s.miles}>
            {p.milestones.map((m) => (
              <View key={m.label} style={[s.mile, m.done && { backgroundColor: colors.accent, borderColor: 'transparent' }]}>
                <Text style={[s.mileTxt, m.done && { color: colors.onAccent }]}>{m.done ? '✓ ' : ''}{m.label}</Text>
              </View>
            ))}
          </View>
          {nextMile && <Text style={[s.cap, { marginTop: 10 }]}>Volgende: {nextMile.label}</Text>}
        </Card>

        <View style={s.tiles}>
          <Tile label="Rustig" value={`${Math.round((allDone > 0 ? easyDone / allDone : p.easyShare) * 100)}%`} sub={allDone > 0 ? 'van je km' : 'gepland'} />
          {recentFb.length > 0 && <Tile label="Inspanning" value={avg((x) => x.rpe).toFixed(1)} sub="op 10" />}
          {recentFb.length > 0 && <Tile label="Vermoeid" value={avg((x) => x.fatigue).toFixed(1)} sub="op 5" warn={avg((x) => x.fatigue) >= 4} />}
        </View>
        <More label="Wat betekenen deze cijfers?" style={{ marginTop: 12, paddingHorizontal: 4 }}>
          {`Richtlijn: ongeveer 80% van je kilometers rustig, de rest pittig.${recentFb.length ? ` Inspanning en vermoeidheid zijn het gemiddelde van je laatste ${recentFb.length} logs${avg((x) => x.fatigue) >= 4 ? ': je lijkt vermoeid, overweeg een rustdag of lichtere week.' : '.'}` : ''}`}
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
  <View style={{ flex: 1, paddingVertical: 14, paddingHorizontal: 14, borderRadius: 22, backgroundColor: strong ? colors.accent : colors.card }}>
    <Text style={{ fontSize: 12.5, fontWeight: '500', color: strong ? colors.onAccent : colors.muted, opacity: strong ? 0.8 : 1 }}>{label}</Text>
    <Text style={{ fontSize: 34, fontWeight: '300', letterSpacing: -1.2, color: strong ? colors.onAccent : colors.text, marginTop: 2 }}>{value}</Text>
  </View>
);

const s = StyleSheet.create({
  hero: { marginTop: 18, backgroundColor: colors.hero, borderRadius: 32, padding: 20 },
  heroMuted: { color: colors.heroMuted, fontSize: 14 },
  heroBig: { color: colors.onHero, fontSize: 38, fontWeight: '300', letterSpacing: -1.4, marginVertical: 2 },
  heroFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.heroLine },
  edit: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.heroFill, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 12 },
  ringNum: { fontSize: 30, fontWeight: '300', color: colors.onHero, letterSpacing: -1, lineHeight: 32 },
  ringSub: { fontSize: 11, color: colors.heroMuted, fontWeight: '500' },
  cap: { color: colors.muted, fontSize: 13, fontWeight: '500' },
  tiles: { flexDirection: 'row', gap: 8, marginTop: 10 },
  tile: { flex: 1, backgroundColor: colors.surface, borderRadius: 24, paddingVertical: 14, paddingHorizontal: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  tileLabel: { color: colors.muted, fontSize: 12.5, fontWeight: '500' },
  tileValue: { fontSize: 32, fontWeight: '300', letterSpacing: -1.2, color: colors.text, marginTop: 6 },
  tileSub: { color: colors.muted, fontSize: 12 },
  status: { fontSize: 15, fontWeight: '600', marginTop: 12 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6, marginBottom: 10 },
  sw: { width: 10, height: 10, borderRadius: 5, marginLeft: 4 },
  miles: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  mile: { borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, backgroundColor: colors.card, paddingVertical: 8, paddingHorizontal: 13 },
  mileTxt: { color: colors.text, fontSize: 13, fontWeight: '500' },
});
