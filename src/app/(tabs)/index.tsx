import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { hrZones } from '@/domain/hrzones';
import { computeProgress, keyOf } from '@/domain/progress';
import { reviewPlan } from '@/domain/review';
import { stageText } from '@/domain/startToRun';
import { addDays, TYPE_COLOR } from '@/lib/calendar';
import { estMinutes, fmtDur, PHASE_LABEL, whyText, ZONES_OF } from '@/lib/coachText';
import { daysUntil, prettyDate, todayIso } from '@/lib/dates';
import { latestWellness } from '@/integrations/garmin';
import { extrasOn, extraType } from '@/lib/extraRuns';
import { asDone, hrText, paceText, TYPE_LABEL } from '@/lib/describe';
import { RunLog } from '@/domain/types';
import { Placed, usePlan } from '@/state/PlanContext';
import { Ring, ZoneBar } from '@/ui/charts';
import { Chip, Heading, Kicker } from '@/ui/components';
import { SwapIcon, TabIcon } from '@/ui/icons';
import { LogModal } from '@/ui/LogModal';
import { More } from '@/ui/More';
import { TAB_SPACE } from '@/ui/TabBar';
import { colors } from '@/ui/theme';
import { Tile, TileGrid } from '@/ui/Tile';
import { WeekStrip } from '@/ui/WeekStrip';

const greet = () => { const h = new Date().getHours(); return h < 6 ? 'Goedenacht,' : h < 12 ? 'Goedemorgen,' : h < 18 ? 'Goedemiddag,' : 'Goedenavond,'; };
const label = (x: Placed) => (x.type === 'strength' ? 'Krachttraining' : TYPE_LABEL[x.type]);

/** Home: greeting, the week as day capsules, the chosen day's training and a few big blocks. */
export default function Home() {
  const { sessionsByDate, goal, weeks, logs, logRun, removeLog, maxHr, fitness, profiles, activeId, feedback, avail, wellness } = usePlan();
  const rec = latestWellness(wellness); // recovery from the watch (Garmin Connect)
  const today = todayIso();
  const [day, setDay] = useState(today);
  const [logging, setLogging] = useState<Placed | null>(null);
  const [extra, setExtra] = useState<{ date: string; log?: RunLog } | null>(null); // a training outside the plan
  const name = profiles.find((p) => p.id === activeId)?.name ?? '';
  const first = name && name !== 'Mijn profiel' ? name.trim().split(' ')[0] : 'loper';

  const runs = (d: string) => (sessionsByDate[d] ?? []).filter((x) => x.type !== 'rest');
  const sel = runs(day);
  const extras = extrasOn(logs, day);
  const canAdd = day <= today;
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

        {/* The week in one slim block, with the heart-rate zones as a quiet reference right below it. */}
        <View style={s.weekBlock}>
          <WeekStrip anyDay={today} selected={day} onSelect={setDay}
            mark={(d) => (d === goal.raceDate ? 'race' : runs(d).some((x) => logs[keyOf(x)]) || extrasOn(logs, d).length ? 'done' : runs(d).length ? 'planned' : 'none')} />
          {!!maxHr && (
            <View style={s.zones} accessibilityLabel="Hartslagzones">
              <Text style={s.zonesLabel} numberOfLines={1}>Hartslagzones · max {maxHr} bpm{zoneOf ? ` · ${label(zoneOf).toLowerCase()}: ${ZONES_OF[zoneOf.type].map((z) => z.toUpperCase()).join('–')}` : ''}</Text>
              <ZoneBar quiet zones={hrZones(maxHr) as unknown as Record<string, [number, number]>} active={zoneOf ? ZONES_OF[zoneOf.type] : []} />
            </View>
          )}
        </View>

        {/* The chosen day's training */}
        {sel.length === 0 ? (
          <View style={[s.hero, { minHeight: 180 }]}>
            <Chip tone="dark" label={day === today ? 'Vandaag' : prettyDate(day)} />
            <Text style={s.heroTitle}>Rustdag</Text>
            <Text style={s.heroSub}>Herstel hoort bij het schema.</Text>
            {canAdd && (
              <View style={s.actions}>
                <Pressable onPress={() => setExtra({ date: day })} accessibilityRole="button" style={({ pressed }) => [s.primary, pressed && { opacity: 0.85 }]}>
                  <View style={s.primaryIcon}><TabIcon name="plus" color="#FFFFFF" size={18} weight="600" /></View>
                  <Text style={s.primaryTxt}>{extras.length ? 'Nog een training loggen' : 'Toch getraind? Log het'}</Text>
                </Pressable>
              </View>
            )}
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

        {/* Trainings you did yourself, outside the plan */}
        {(extras.length > 0 || (canAdd && sel.length > 0)) && (
          <TileGrid style={{ marginTop: 12 }}>
            {extras.map((l) => (
              <Tile key={l.key} full onPress={() => setExtra({ date: l.date, log: l })} a11y={`Extra training aanpassen`} style={{ paddingVertical: 14 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 40 }}>
                  <View style={[s.extraDot, { backgroundColor: TYPE_COLOR[extraType(l)].bg }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.tileLabel}>Extra · {TYPE_LABEL[extraType(l)]}</Text>
                    <Text style={s.extraVal}>✓ {l.km ? `${l.km} km · ` : ''}{l.minutes} min{l.avgHr ? ` · ${l.avgHr} bpm` : ''}</Text>
                  </View>
                </View>
              </Tile>
            ))}
            {canAdd && sel.length > 0 && (
              <Pressable onPress={() => setExtra({ date: day })} accessibilityRole="button" style={({ pressed }) => [s.addExtra, pressed && { opacity: 0.7 }]}>
                <TabIcon name="plus" color={colors.accentInk} size={16} weight="600" />
                <Text style={s.addExtraTxt}>Extra training toevoegen</Text>
              </Pressable>
            )}
          </TileGrid>
        )}

        {/* Big blocks */}
        <TileGrid style={{ marginTop: 12 }}>
          <Tile full onPress={() => router.push('/week')}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
              <Ring value={week?.targetKm ? weekDone / week.targetKm : 0} size={86} stroke={8} color={colors.accent}>
                <Text style={s.ringNum}>{Math.round(weekDone * 100) / 100}</Text>
              </Ring>
              <View style={{ flex: 1 }}>
                <Text style={s.tileLabel}>Deze week</Text>
                <Text style={s.tileValue}>{Math.round(weekDone * 100) / 100}<Text style={s.tileUnit}> / {week?.targetKm ?? 0} km</Text></Text>
                <Text style={s.tileSub}>{weekDoneCount} van {weekSessions.length} trainingen gedaan</Text>
              </View>
            </View>
          </Tile>

          {rec && (rec.rhr || rec.hrv || rec.sleepMin) ? (
            <Tile full onPress={() => router.push('/progress')} a11y="Herstel">
              <Text style={s.tileLabel}>Herstel · Garmin</Text>
              <View style={s.recRow}>
                {rec.sleepMin ? <View style={s.recCol}><Text style={s.recVal}>{Math.floor(rec.sleepMin / 60)}u{String(rec.sleepMin % 60).padStart(2, '0')}</Text><Text style={s.recLbl}>slaap{rec.sleepScore ? ` · ${rec.sleepScore}` : ''}</Text></View> : null}
                {rec.rhr ? <View style={s.recCol}><Text style={s.recVal}>{rec.rhr}</Text><Text style={s.recLbl}>rusthartslag</Text></View> : null}
                {rec.hrv ? <View style={s.recCol}><Text style={s.recVal}>{rec.hrv}</Text><Text style={s.recLbl}>HRV (ms)</Text></View> : null}
              </View>
            </Tile>
          ) : null}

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
        </TileGrid>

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
      <LogModal
        extra
        visible={!!extra}
        title={extra ? `Buiten je schema · ${prettyDate(extra.date)}` : ''}
        planned={{ km: 0, minutes: 0 }}
        existing={extra?.log}
        keyId=""
        dateIso={extra?.date ?? today}
        onSave={logRun}
        onRemove={() => extra?.log && removeLog(extra.log.key)}
        onClose={() => setExtra(null)}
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
  tileLabel: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  tileValue: { color: colors.text, fontSize: 30, fontWeight: '300', letterSpacing: -1, marginTop: 2 },
  tileBig: { color: colors.text, fontSize: 46, fontWeight: '300', letterSpacing: -2, marginTop: 14 },
  tileUnit: { fontSize: 16, fontWeight: '500', letterSpacing: 0 },
  tileSub: { color: colors.muted, fontSize: 13, marginTop: 2, paddingRight: 36 },
  weekBlock: { marginTop: 16, backgroundColor: colors.surface, borderRadius: 24, paddingVertical: 12, paddingHorizontal: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  zones: { marginTop: 10, paddingTop: 10, paddingHorizontal: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  zonesLabel: { color: colors.muted, fontSize: 11.5, fontWeight: '500', marginBottom: 6 },
  extraDot: { width: 12, height: 12, borderRadius: 6 },
  extraVal: { color: colors.text, fontSize: 18, fontWeight: '500', marginTop: 2, letterSpacing: -0.3 },
  addExtra: { flexBasis: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 28, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.line },
  addExtraTxt: { color: colors.accentInk, fontSize: 15, fontWeight: '600' },
  recRow: { flexDirection: 'row', gap: 18, marginTop: 8, paddingRight: 40 },
  recCol: { flexShrink: 1 },
  recLbl: { color: colors.muted, fontSize: 13 },
  recVal: { color: colors.text, fontSize: 30, fontWeight: '300', letterSpacing: -1 },
  ringNum: { fontSize: 24, fontWeight: '300', color: colors.text, letterSpacing: -1 },
});
