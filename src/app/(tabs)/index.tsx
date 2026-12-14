import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { hrZones } from '@/domain/hrzones';
import { computeProgress, keyOf } from '@/domain/progress';
import { reviewPlan } from '@/domain/review';
import { stageText } from '@/domain/startToRun';
import { addDays } from '@/lib/calendar';
import { estMinutes, fmtDur, PHASE_LABEL, whyText, ZONES_OF } from '@/lib/coachText';
import { daysUntil, prettyDate, todayIso } from '@/lib/dates';
import { asDone, hrText, paceText, TYPE_LABEL } from '@/lib/describe';
import { Placed, usePlan } from '@/state/PlanContext';
import { Ring, ZoneBar } from '@/ui/charts';
import { Chip, Heading, Kicker } from '@/ui/components';
import { SwapIcon, TabIcon } from '@/ui/icons';
import { LogModal } from '@/ui/LogModal';
import { More } from '@/ui/More';
import { TAB_SPACE } from '@/ui/TabBar';
import { colors, nested } from '@/ui/theme';
import { WeekStrip } from '@/ui/WeekStrip';

const greet = () => { const h = new Date().getHours(); return h < 6 ? 'Goedenacht,' : h < 12 ? 'Goedemorgen,' : h < 18 ? 'Goedemiddag,' : 'Goedenavond,'; };
const label = (x: Placed) => (x.type === 'strength' ? 'Krachttraining' : TYPE_LABEL[x.type]);

/** Home: greeting, the week as day capsules, the chosen day's training and a few big blocks. */
export default function Home() {
  const { sessionsByDate, goal, weeks, logs, logRun, removeLog, maxHr, fitness, profiles, activeId, feedback, avail } = usePlan();
  const today = todayIso();
  const [day, setDay] = useState(today);
  const [logging, setLogging] = useState<Placed | null>(null);
  const name = profiles.find((p) => p.id === activeId)?.name ?? '';
  const first = name && name !== 'Mijn profiel' ? name.trim().split(' ')[0] : 'loper';

  const runs = (d: string) => (sessionsByDate[d] ?? []).filter((x) => x.type !== 'rest');
  const sel = runs(day);
  const week = weeks.find((w) => w.start <= today && today < addDays(w.start, 7));
  const weekDone = Object.values(logs).filter((l) => week && l.date >= week.start && l.date < addDays(week.start, 7)).reduce((a, l) => a + l.km, 0);
  const left = daysUntil(goal.raceDate);
  const nextLong = useMemo(() => Object.values(sessionsByDate).flat().filter((x) => x.type === 'long' && x.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0], [sessionsByDate, today]);
  const p = useMemo(() => computeProgress({ weeks, logs, goal, fitness, today }), [weeks, logs, goal, fitness, today]);
  const review = useMemo(() => reviewPlan({ weeks, goal, fitness, sessions: Object.values(sessionsByDate).flat(), feedback, today, maxRunDays: avail.maxRunDays }), [weeks, goal, fitness, sessionsByDate, feedback, today, avail.maxRunDays]);
  const zoneOf = sel.find((x) => ZONES_OF[x.type].length > 0);
  const weekSessions = week ? week.sessions.filter((x) => x.type !== 'rest') : [];
  const weekDoneCount = weekSessions.filter((x) => logs[keyOf(x)]).length;

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: TAB_SPACE }} showsVerticalScrollIndicator={false}>
        <View style={{ paddingRight: 100, minHeight: 50 }}>
          <Kicker>{prettyDate(today)}</Kicker>
          <Heading size={30} light={greet()}>{first}</Heading>
        </View>

        <View style={{ marginTop: 20 }}>
          <WeekStrip anyDay={today} selected={day} onSelect={setDay}
            mark={(d) => (d === goal.raceDate ? 'race' : runs(d).some((x) => logs[keyOf(x)]) ? 'done' : runs(d).length ? 'planned' : 'none')} />
        </View>

        {/* The chosen day's training */}
        {sel.length === 0 ? (
          <View style={[s.hero, { minHeight: 180 }]}>
            <Chip tone="dark" label={day === today ? 'Vandaag' : prettyDate(day)} />
            <Text style={s.heroTitle}>Rustdag</Text>
            <Text style={s.heroSub}>Herstel hoort bij het schema.</Text>
            <More onDark label="Tips" style={{ marginTop: 12 }}>Slaap goed, eet voldoende en wandel eventueel licht. Morgen sta je weer fris aan de start.</More>
          </View>
        ) : sel.map((planned) => {
          const log = logs[keyOf(planned)];
          const x = asDone(planned, log); // what was really run, once logged
          const strength = x.type === 'strength';
          const mins = estMinutes(x);
          const canLog = x.date <= today;
          return (
            <View key={x.type + x.origDate} style={s.hero}>
              <View style={s.heroTop}>
                <Chip tone="dark" label={day === today ? 'Vandaag' : prettyDate(day)} />
                {log ? <Chip tone="lime" label="✓" /> : week && day >= week.start && day < addDays(week.start, 7) ? <Chip tone="dark" label={week.phase === 'start' ? 'Start to Run' : `${PHASE_LABEL[week.phase]}fase`} /> : null}
              </View>
              <Text style={s.heroTitle}>{strength ? x.note : label(x)}</Text>
              {!strength && (
                <Text style={s.big}>{x.type === 'runwalk' ? x.minutes ?? mins : x.km || '—'}<Text style={s.unit}> {x.type === 'runwalk' ? 'min' : 'km'}</Text></Text>
              )}
              <View style={s.chips}>
                {mins > 0 && x.type !== 'runwalk' && <Meta icon="clock" text={`≈ ${fmtDur(mins)}`} />}
                {x.type === 'runwalk' && x.intervals && <Meta icon="pulse" text={stageText(x.intervals)} />}
                {!strength && <Meta icon="arrow" text={paceText(x)} />}
                {!strength && hrText(x, fitness.maxHr) !== '—' && <Meta icon="heart" text={hrText(x, fitness.maxHr)} />}
                {x.exercises && <Meta icon="check" text={`${x.exercises.length} oefeningen`} />}
              </View>
              {log && <Text style={s.heroSub}>Gelogd: {log.km ? `${log.km} km · ` : ''}{log.minutes} min{log.avgHr ? ` · ${log.avgHr} bpm` : ''}</Text>}
              <View style={s.actions}>
                {canLog && (
                  <Pressable onPress={() => setLogging(x)} accessibilityRole="button" style={({ pressed }) => [s.primary, pressed && { opacity: 0.85 }]}>
                    <View style={s.primaryIcon}><SwapIcon name={log ? 'check' : 'arrow'} color="#FFFFFF" size={18} weight="600" /></View>
                    <Text style={s.primaryTxt}>{log ? 'Log aanpassen' : 'Gedaan? Log het'}</Text>
                  </Pressable>
                )}
                {!strength && x.type !== 'race' && x.type !== 'runwalk' && (
                  <Round icon="route" a11y="Route maken" onPress={() => router.push(`/route?km=${x.km}&type=${x.type}&label=${encodeURIComponent(TYPE_LABEL[x.type])}`)} />
                )}
                <Round icon="chevron" a11y="Details" onPress={() => router.push(`/training/${x.origDate}?type=${x.type}`)} label={canLog ? undefined : 'Details'} />
              </View>
              <More onDark label="Waarom deze training?" style={{ marginTop: 14 }}>{whyText(x.type, week?.phase)}</More>
            </View>
          );
        })}

        {/* Big blocks */}
        <View style={s.grid}>
          <Tile style={{ flexBasis: '100%' }} onPress={() => router.push('/week')}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
              <Ring value={week?.targetKm ? weekDone / week.targetKm : 0} size={86} stroke={8} color={colors.accent}>
                <Text style={s.ringNum}>{Math.round(weekDone)}</Text>
              </Ring>
              <View style={{ flex: 1 }}>
                <Text style={s.tileLabel}>Deze week</Text>
                <Text style={s.tileValue}>{Math.round(weekDone)}<Text style={s.tileUnit}> / {week?.targetKm ?? 0} km</Text></Text>
                <Text style={s.tileSub}>{weekDoneCount} van {weekSessions.length} trainingen gedaan</Text>
              </View>
            </View>
          </Tile>

          <Tile tone="accent" onPress={() => nextLong && router.push(`/training/${nextLong.origDate}?type=long`)}>
            <Text style={[s.tileLabel, { color: colors.onAccent, opacity: 0.8 }]}>Lange loop</Text>
            <Text style={[s.tileBig, { color: colors.onAccent }]}>{nextLong ? nextLong.km : '—'}<Text style={s.tileUnit}> km</Text></Text>
            <Text style={[s.tileSub, { color: colors.onAccent, opacity: 0.8 }]}>{nextLong ? prettyDate(nextLong.date) : 'Geen meer gepland'}</Text>
          </Tile>

          <Tile tone="dark" onPress={() => router.push('/progress')}>
            <Text style={[s.tileLabel, { color: colors.heroMuted }]}>{goal.name}</Text>
            <Text style={[s.tileBig, { color: colors.onHero }]}>{Math.max(0, left)}<Text style={s.tileUnit}> dagen</Text></Text>
            <Text style={[s.tileSub, { color: colors.heroMuted }]}>{left > 0 ? 'tot de start' : left === 0 ? 'Wedstrijddag!' : 'Afgelopen'}</Text>
          </Tile>

          <Tile onPress={() => router.push('/progress')}>
            <Text style={s.tileLabel}>Voortgang</Text>
            <Text style={s.tileBig}>{Math.round(p.timePct * 100)}<Text style={s.tileUnit}>%</Text></Text>
            <Text style={s.tileSub}>{p.doneRuns} trainingen gelogd</Text>
          </Tile>

          <Tile onPress={() => router.push('/coach')}>
            <Text style={s.tileLabel}>Coachcontrole</Text>
            <Text style={s.tileBig}>{review.passed}<Text style={s.tileUnit}>/{review.total}</Text></Text>
            <Text style={[s.tileSub, review.passed < review.total && { color: colors.warn }]}>{review.passed < review.total ? 'Bekijk aandachtspunten' : 'Alles in orde'}</Text>
          </Tile>

        </View>

        {/* Heart-rate zones: always there as a quiet reference, today's zone slightly stronger. */}
        {!!maxHr && (
          <View style={s.zones} accessibilityLabel="Hartslagzones">
            <Text style={s.zonesLabel}>Hartslagzones · max {maxHr} bpm{zoneOf ? ` · ${label(zoneOf).toLowerCase()}: ${ZONES_OF[zoneOf.type].map((z) => z.toUpperCase()).join('–')}` : ''}</Text>
            <ZoneBar quiet zones={hrZones(maxHr) as unknown as Record<string, [number, number]>} active={zoneOf ? ZONES_OF[zoneOf.type] : []} />
          </View>
        )}
      </ScrollView>

      <LogModal
        visible={!!logging}
        title={logging ? `${label(logging)} · ${prettyDate(logging.date)}` : ''}
        strength={logging?.type === 'strength'}
        planned={{ km: logging?.km ?? 0, minutes: logging ? estMinutes(logging) : 0 }}
        existing={logging ? logs[keyOf(logging)] : undefined}
        keyId={logging ? keyOf(logging) : ''}
        dateIso={logging ? (logging.date <= today ? logging.date : today) : today}
        onSave={logRun}
        onRemove={() => logging && removeLog(keyOf(logging))}
        onClose={() => setLogging(null)}
      />
    </SafeAreaView>
  );
}

const Meta = ({ icon, text }: { icon: 'clock' | 'arrow' | 'heart' | 'check' | 'calendar' | 'pulse'; text: string }) => (
  <View style={s.meta}><TabIcon name={icon} color={colors.heroMuted} size={15} /><Text style={s.metaTxt}>{text}</Text></View>
);

const Round = ({ icon, a11y, onPress, label: lbl }: { icon: 'route' | 'chevron'; a11y: string; onPress: () => void; label?: string }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} style={({ pressed }) => [s.round, lbl ? { flex: 1, flexDirection: 'row', gap: 8, paddingHorizontal: 18 } : null, pressed && { opacity: 0.75 }]}>
    {lbl ? <Text style={{ color: colors.onHero, fontWeight: '600', fontSize: 15 }}>{lbl}</Text> : null}
    <TabIcon name={icon} color={colors.onHero} size={20} weight={lbl ? '600' : '500'} />
  </Pressable>
);

function Tile({ children, tone, style, onPress }: { children: React.ReactNode; tone?: 'accent' | 'dark'; style?: object; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.tile, tone === 'accent' && { backgroundColor: colors.accent }, tone === 'dark' && { backgroundColor: colors.hero, borderColor: colors.heroLine }, style, pressed && { opacity: 0.85 }]}>
      {children}
      {onPress && <View style={[s.tileArrow, tone && { backgroundColor: 'rgba(255,255,255,0.16)' }]}><TabIcon name="arrow" color={tone === 'accent' ? colors.onAccent : tone === 'dark' ? colors.onHero : colors.text} size={16} /></View>}
    </Pressable>
  );
}

const s = StyleSheet.create({
  hero: { marginTop: 18, backgroundColor: colors.hero, borderRadius: 32, padding: 22 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroTitle: { color: colors.onHero, fontSize: 26, fontWeight: '600', letterSpacing: -0.6, marginTop: 16 },
  heroSub: { color: colors.heroMuted, fontSize: 15, marginTop: 8, lineHeight: 21 },
  big: { color: colors.onHero, fontSize: 76, lineHeight: 82, fontWeight: '200', letterSpacing: -3, marginTop: 2 },
  unit: { fontSize: 22, fontWeight: '500', letterSpacing: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.heroFill, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.heroLine },
  metaTxt: { color: colors.onHero, fontSize: 13, fontWeight: '500' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 20, alignItems: 'center' },
  primary: { flex: 1, height: 56, borderRadius: 28, backgroundColor: colors.onHero, flexDirection: 'row', alignItems: 'center', padding: 6, gap: 12 },
  primaryIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#101815', alignItems: 'center', justifyContent: 'center' },
  primaryTxt: { color: '#101815', fontSize: 16, fontWeight: '600' },
  round: { height: 56, minWidth: 56, borderRadius: 28, backgroundColor: colors.heroFill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.heroLine, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  tile: { flexGrow: 1, flexBasis: '45%', backgroundColor: colors.surface, borderRadius: 28, padding: 18, minHeight: 150, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  tileArrow: { position: 'absolute', right: nested(28, 17), bottom: nested(28, 17), width: 34, height: 34, borderRadius: 17, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  tileValue: { color: colors.text, fontSize: 30, fontWeight: '300', letterSpacing: -1, marginTop: 2 },
  tileBig: { color: colors.text, fontSize: 46, fontWeight: '300', letterSpacing: -2, marginTop: 14 },
  tileUnit: { fontSize: 16, fontWeight: '500', letterSpacing: 0 },
  tileSub: { color: colors.muted, fontSize: 13, marginTop: 2, paddingRight: 36 },
  zones: { marginTop: 18, paddingHorizontal: 6 },
  zonesLabel: { color: colors.muted, fontSize: 12, fontWeight: '500', marginBottom: 8 },
  ringNum: { fontSize: 24, fontWeight: '300', color: colors.text, letterSpacing: -1 },
});
