import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feasibility, fmtGoalTime } from '@/domain/fitness';
import { computeProgress } from '@/domain/progress';
import { fmtDur } from '@/lib/coachText';
import { prettyDate, todayIso } from '@/lib/dates';
import { TYPE_LABEL } from '@/lib/describe';
import { SessionType } from '@/domain/types';
import { sportName } from '@/integrations/garmin';
import { useGarminSync, useIntervalsSync, useStravaSync } from '@/integrations/useSync';
import { usePlan } from '@/state/PlanContext';
import { Ring } from '@/ui/charts';
import { Chip, Heading, Kicker } from '@/ui/components';
import { TabIcon } from '@/ui/icons';
import { More } from '@/ui/More';
import { TAB_SPACE } from '@/ui/TabBar';
import { Tile, TileGrid, TileLabel, TileSub, TileValue } from '@/ui/Tile';
import { colors } from '@/ui/theme';

const FEAS = { safe: ['Ruim haalbaar', 'ok'], realistic: ['Realistisch', 'ok'], ambitious: ['Ambitieus', 'warn'], unrealistic: ['Zeer ambitieus', 'warn'] } as const;
const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const paceStr = (minPerKm: number) => { const sec = Math.round(minPerKm * 60); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; };

/** Your goal and how far along you are: key numbers, predicted time, kilometres per week and your latest trainings. */
export default function Progress() {
  const { weeks, logs, goal, fitness, feedback, planStart, garmin, strava, intervals, activities } = usePlan();
  const gsync = useGarminSync();
  const ssync = useStravaSync();
  const isync = useIntervalsSync();
  const today = todayIso();
  const p = useMemo(() => computeProgress({ weeks, logs, goal, fitness, today }), [weeks, logs, goal, fitness, today]);
  const km = goal.distanceKm;
  const hasLogs = Object.keys(logs).length > 0;
  const diff = p.targetMin ? p.nowPredMin - p.targetMin : undefined;
  const gain = p.startPredMin - p.nowPredMin;
  const feas = p.targetMin ? FEAS[feasibility(p.targetMin, p.nowPredMin)] : undefined;
  // Everything since the start of this goal.
  const since = planStart ?? weeks[0]?.start ?? today;
  const sinceStart = Object.values(logs).filter((l) => l.date >= since && l.date <= today);
  const kmSince = r2(sinceStart.reduce((a, l) => a + l.km, 0));
  const shortSince = prettyDate(since).split(' ').slice(1).join(' ');
  const shownWeeks = p.weekly.filter((w) => !w.future).slice(-8);
  // Logged runs plus other sports from the watch (cycling, swimming…), newest first.
  const others = (activities ?? []).filter((a) => a.sport && a.date >= since && a.date <= today)
    .map((a) => ({ key: `sport-${a.id ?? a.date + a.minutes}`, date: a.date, km: a.km, minutes: Math.round(a.minutes), avgHr: a.avgHr, sport: a.sport }));
  const latest = [...sinceStart.map((l) => ({ ...l, sport: undefined as string | undefined })), ...others]
    .sort((a, b) => b.date.localeCompare(a.date) || b.key.localeCompare(a.key)).slice(0, 6);
  const runLogs = Object.values(logs).filter((l) => !l.key.endsWith('|strength'));
  const easyDone = runLogs.filter((l) => /\|(easy|long)$/.test(l.key)).reduce((a, l) => a + l.km, 0);
  const allDone = runLogs.reduce((a, l) => a + l.km, 0);
  const recentFb = [...feedback].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const avg = (f: (x: (typeof feedback)[number]) => number) => (recentFb.length ? recentFb.reduce((a, x) => a + f(x), 0) / recentFb.length : 0);
  const tired = avg((x) => x.fatigue) >= 4;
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

        <TileGrid>
          <Tile><TileLabel>Trainingen</TileLabel><TileValue>{sinceStart.length}</TileValue><TileSub>gelogd sinds {shortSince}</TileSub></Tile>
          <Tile tone="accent"><TileLabel tone="accent">Kilometers</TileLabel><TileValue tone="accent" unit="km">{kmSince}</TileValue><TileSub tone="accent">gelopen sinds {shortSince}</TileSub></Tile>
          <Tile><TileLabel>Langste loop</TileLabel><TileValue unit="km">{r2(Math.max(0, p.longestDone))}</TileValue><TileSub>doel {p.longTarget} km</TileSub></Tile>
          <Tile><TileLabel>Rustig</TileLabel><TileValue unit="%">{Math.round((allDone > 0 ? easyDone / allDone : p.easyShare) * 100)}</TileValue><TileSub>{allDone > 0 ? 'van je km' : 'gepland'}</TileSub></Tile>
        </TileGrid>
        {!hasLogs && <Text style={[s.cap, { marginTop: 10, textAlign: 'center' }]}>Nog niets gelogd: tik “Gedaan? Log het” op Home na een training.</Text>}

        <TileGrid><Tile full>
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
        </Tile></TileGrid>

        {/* One row per week: the bar fills towards that week's planned kilometres. */}
        <TileGrid><Tile full>
          <Kicker>Kilometers per week</Kicker>
          <Text style={[s.cap, { marginTop: 2 }]}>Gelopen tegenover gepland, de volle balk is het weekdoel</Text>
          <View style={{ marginTop: 12, gap: 12 }}>
            {shownWeeks.map((w) => {
              const n = p.weekly.indexOf(w) + 1;
              const pct = w.planned > 0 ? Math.min(1, w.done / w.planned) : 0;
              const reached = w.planned > 0 && w.done >= w.planned;
              return (
                <View key={w.start} accessibilityLabel={`Week ${n}: ${r2(w.done)} van ${w.planned} kilometer`}>
                  <View style={s.wkHead}>
                    <Text style={[s.wkName, w.current && { color: colors.accentInk }]}>Week {n}{w.current ? ' · nu' : ''}</Text>
                    <Text style={s.wkVal}><Text style={s.wkDone}>{r2(w.done)}</Text> / {w.planned} km{reached ? ' ✓' : ''}</Text>
                  </View>
                  <View style={s.track}><View style={[s.fill, { width: `${pct * 100}%` }, w.current && { backgroundColor: colors.accentInk }]} /></View>
                </View>
              );
            })}
          </View>
        </Tile></TileGrid>

        {/* Latest trainings */}
        <TileGrid><Tile full>
          <Kicker>Laatste trainingen</Kicker>
          {/* Where the runs come from: Strava (with your Garmin) or Garmin Connect sync by themselves; this shows when and lets you fetch now. */}
          {intervals || strava || garmin ? (
            <View style={s.syncRow}>
              <Text style={[s.cap, { flex: 1 }]} numberOfLines={2}>{isync.busy || ssync.busy || gsync.busy ? 'Ophalen…' : isync.msg || ssync.msg || gsync.msg || `${intervals ? 'intervals.icu' : strava ? 'Strava' : 'Garmin'} bijgewerkt ${(intervals ?? strava ?? garmin)?.lastSync ? new Date((intervals ?? strava ?? garmin)!.lastSync!).toLocaleString('nl-BE', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : 'nog niet'}`}</Text>
              <Pressable onPress={() => { if (intervals) isync.run(); if (strava) ssync.run(); if (garmin) gsync.run(); }} disabled={isync.busy || ssync.busy || gsync.busy} accessibilityRole="button" hitSlop={6}><Text style={s.syncLink}>Nu ophalen</Text></Pressable>
            </View>
          ) : (
            <Pressable onPress={() => router.push('/settings/koppelingen')} accessibilityRole="button" style={s.syncRow}>
              <Text style={[s.cap, { flex: 1 }]}>Koppel je Garmin (gratis via intervals.icu) om je loopjes automatisch te loggen.</Text>
              <Text style={s.syncLink}>Koppelen</Text>
            </Pressable>
          )}
          {latest.length === 0 && <Text style={[s.cap, { marginTop: 8 }]}>Nog niets gelogd sinds {shortSince}.</Text>}
          {latest.map((l, i) => {
            const type = l.key.split('|')[1] as SessionType;
            const pace = !l.sport && l.km > 0 && l.minutes > 0 ? l.minutes / l.km : 0;
            return (
              <View key={l.key} style={[s.logRow, i > 0 && s.logLine]}>
                <View style={{ flex: 1 }}>
                  <Text style={s.logTitle} numberOfLines={1}>{l.sport ? sportName(l.sport) : `${TYPE_LABEL[type] ?? 'Training'}${l.key.includes('#') ? ' · extra' : ''}`}</Text>
                  <Text style={s.cap}>{prettyDate(l.date)}{pace ? ` · ${paceStr(pace)} /km` : ''}{l.avgHr ? ` · ${l.avgHr} bpm` : ''}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={s.logKm}>{l.km ? `${r2(l.km)} km` : fmtDur(l.minutes)}</Text>
                  {l.km > 0 && <Text style={s.cap}>{fmtDur(l.minutes)}</Text>}
                </View>
              </View>
            );
          })}
        </Tile></TileGrid>

        {recentFb.length > 0 && (
          <TileGrid>
            <Tile><TileLabel>Inspanning</TileLabel><TileValue unit="/ 10">{avg((x) => x.rpe).toFixed(1)}</TileValue><TileSub>laatste {recentFb.length} logs</TileSub></Tile>
            <Tile><TileLabel>Vermoeid</TileLabel><TileValue color={tired ? colors.warn : undefined} unit="/ 5">{avg((x) => x.fatigue).toFixed(1)}</TileValue><TileSub>{tired ? 'neem wat rust' : 'gemiddeld'}</TileSub></Tile>
          </TileGrid>
        )}
        <More label="Wat betekenen deze cijfers?" style={{ marginTop: 12, paddingHorizontal: 4 }}>
          {`Richtlijn: ongeveer 80% van je kilometers rustig, de rest pittig.${recentFb.length ? ` Inspanning en vermoeidheid zijn het gemiddelde van je laatste ${recentFb.length} logs${avg((x) => x.fatigue) >= 4 ? ': je lijkt vermoeid, overweeg een rustdag of lichtere week.' : '.'}` : ''}`}
        </More>
      </ScrollView>
    </SafeAreaView>
  );
}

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
  status: { fontSize: 15, fontWeight: '600', marginTop: 12 },
  wkHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 5 },
  wkName: { color: colors.muted, fontSize: 13, fontWeight: '500' },
  wkVal: { color: colors.muted, fontSize: 13 },
  wkDone: { color: colors.text, fontSize: 15, fontWeight: '600' },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.card, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5, backgroundColor: colors.accent },
  syncRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6, marginBottom: 2 },
  syncLink: { color: colors.accentInk, fontSize: 14, fontWeight: '600' },
  logRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  logLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  logTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  logKm: { color: colors.text, fontSize: 16, fontWeight: '600' },
});
