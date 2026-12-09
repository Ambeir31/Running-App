import { carefulReasons, isCareful } from '@/domain/health';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { reviewPlan } from '@/domain/review';
import { PHASE_LABEL } from '@/lib/coachText';
import { fmtPace, prettyDate, todayIso, weekdayShort } from '@/lib/dates';
import { TYPE_LABEL } from '@/lib/describe';
import { planSummary } from '@/lib/planShare';
import { reviewPrompt } from '@/lib/reviewPrompt';
import { copyText, shareText } from '@/routes/share';
import { Placed, usePlan } from '@/state/PlanContext';
import { Bars } from '@/ui/charts';
import { Bar, Card, Chip, Heading, Kicker, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';

const addDays = (d: string, n: number) => new Date(new Date(d + 'T00:00:00Z').getTime() + n * 86400000).toISOString().slice(0, 10);
const fmtShort = (d: string) => prettyDate(d).split(' ').slice(1).join(' ');

export default function Schema() {
  const { weeks, sessionsByDate, moveSession, goal, feedback, weeklyKm, longestRunKm, vdot, maxHr, logs, avail, health } = usePlan();
  const [moving, setMoving] = useState<Placed | null>(null);
  const [open, setOpen] = useState(false);
  const [extra, setExtra] = useState(0);
  const [showPast, setShowPast] = useState(false);
  const today = todayIso();
  const cur = Math.max(0, weeks.findIndex((w) => w.start <= today && today < addDays(w.start, 7)));
  const first = showPast ? 0 : cur;
  const last = Math.min(weeks.length, cur + 4 + extra * 4);
  const shown = weeks.slice(first, last);
  const peak = Math.max(1, ...weeks.map((w) => w.targetKm));

  const fitness = useMemo(() => ({ weeklyKm, longestRunKm, vdot, maxHr }), [weeklyKm, longestRunKm, vdot, maxHr]);
  const review = useMemo(
    () => reviewPlan({ weeks, goal, fitness, sessions: Object.values(sessionsByDate).flat(), feedback, today, maxRunDays: avail.maxRunDays }),
    [weeks, goal, fitness, sessionsByDate, feedback, today, avail.maxRunDays]
  );
  const gp = goal.targetTimeMin ? goal.targetTimeMin / goal.distanceKm : undefined;
  const raceplan = gp
    ? goal.distanceKm >= 40
      ? `Start op ${fmtPace(gp + 0.08)}/km en loop niet sneller dan ${fmtPace(gp)}/km tot km 30; blijf onder ongeveer 160 bpm tot dan. Versnel pas in de laatste 10 km als het goed voelt. Neem 60 g koolhydraten per uur.`
      : `Start op ${fmtPace(gp + 0.05)}/km en bewaar de eerste helft; versnel in het laatste derde als het goed voelt.`
    : 'Start rustig, bewaar de eerste helft en versnel pas in het laatste derde.';
  const warnings = review.checks.filter((c) => !c.ok);
  const moveDays = moving ? Array.from({ length: 7 }, (_, i) => addDays(addDays(moving.date, -((new Date(moving.date + 'T00:00:00Z').getUTCDay() + 6) % 7)), i)) : [];

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <Kicker style={{ paddingRight: 52 }}>{goal.name} · {weeks.length} weken</Kicker>
        <Heading size={46}>Schema</Heading>
        {isCareful(health) && (
          <Card style={{ marginTop: 10 }}>
            <Kicker color={colors.accent}>Aangepast aan jou</Kicker>
            <Text style={{ color: colors.text, fontSize: 14, lineHeight: 19 }}>Dit is een voorzichtig schema ({carefulReasons(health).join(', ')}): langere opbouw, lager maximaal volume en geen harde intervallen. Pijn? Stop en overleg met een arts of fysio.</Text>
          </Card>
        )}

        <Card style={{ marginTop: 14 }}>
          <Kicker style={{ marginBottom: 8 }}>Weekvolume tot de wedstrijd (km)</Kicker>
          <Bars height={84} data={weeks.map((w, i) => ({ label: String(i + 1), value: w.targetKm, highlight: i === cur, dim: i < cur }))} />
          <Text style={s.muted}>Elke 4e week is lichter om te herstellen. Piek {peak} km.</Text>
        </Card>

        <Card style={{ marginTop: 14 }}>
          <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={[s.badge, { backgroundColor: warnings.length ? '#FBE9CF' : '#DDF1E6' }]}>
              <Text style={{ fontWeight: '900', fontSize: 18, color: warnings.length ? '#7A4500' : '#17623B' }}>{warnings.length ? '!' : '✓'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Kicker>Coachcontrole</Kicker>
              <Text style={s.cardTitle}>{review.passed}/{review.total} richtlijnen in orde</Text>
            </View>
            <Text style={s.chev}>{open ? '▴' : '▾'}</Text>
          </Pressable>
          {open && (
            <View style={{ marginTop: 12, gap: 10 }}>
              {review.checks.map((c) => (
                <View key={c.id} style={{ flexDirection: 'row', gap: 10 }}>
                  <Text style={{ color: c.ok ? colors.ok : colors.warn, fontWeight: '900', width: 16 }}>{c.ok ? '✓' : '!'}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.checkTitle}>{c.title}</Text>
                    <Text style={s.muted}>{c.detail}</Text>
                    {c.source ? <Text style={s.src}>Bron: {c.source}</Text> : null}
                  </View>
                </View>
              ))}
              <Text style={[s.muted, { marginTop: 4 }]}>Dit is een automatische toets aan gangbare trainingsrichtlijnen, geen vervanging van een erkende coach of arts. Laat het schema zeker bekijken bij blessures of gezondheidsklachten.</Text>
            </View>
          )}
          <Pill label="Laat door AI nakijken (kopieer vraag)" style={{ marginTop: 14 }} onPress={() => { void copyText('Schema-controle', reviewPrompt(goal, weeks, review, maxHr, weeklyKm, longestRunKm)); Linking.openURL('https://claude.ai/new'); }} />
          <Pill label="Deel schema met coach / fysio" style={{ marginTop: 10 }} onPress={() => shareText('Trainingsschema', planSummary(goal, weeks, review, maxHr, weeklyKm, longestRunKm))} />
        </Card>

        <Card style={{ marginTop: 14 }}>
          <Kicker>Spelregels naast de trainingen</Kicker>
          {[
            ['Brandstof', 'Oefen op elke lange loop vanaf 20 km en op de wedstrijdtempo-lopen je wedstrijdbrandstof: ongeveer 60 g koolhydraten per uur (gel, drank, banaan). Probeer niets nieuws op wedstrijddag.'],
            ['Gemiste training', '1 tot 3 dagen gemist: ga gewoon verder, niet inhalen. Een week gemist: hervat op het niveau van de week ervoor. Twee weken of meer: bouw bewust terug en bekijk je doel opnieuw.'],
            ['Ziek of pijn', 'Bij koorts of ziekte geen training. Pas weer rustig starten na 1 tot 2 dagen zonder klachten. Aanhoudende pijn: rust en laat het nakijken.'],
            ['Raceplan', raceplan],
            ['Laatste dagen', 'De 2 dagen voor de wedstrijd mag je koolhydraatrijker eten (ongeveer 8 tot 10 g per kg lichaamsgewicht per dag), blijf drinken en probeer niets nieuws. Geen zware beenkracht de laatste 2 weken.'],
          ].map(([t, d]) => (
            <View key={t} style={{ marginTop: 10 }}>
              <Text style={s.checkTitle}>{t}</Text>
              <Text style={s.muted}>{d}</Text>
            </View>
          ))}
          <Text style={[s.muted, { marginTop: 10, fontStyle: 'italic' }]}>Algemene richtlijnen, geen persoonlijk medisch of voedingsadvies.</Text>
        </Card>

        {cur > 0 && <Pill label={showPast ? 'Verberg eerdere weken' : `Toon ${cur} eerdere week${cur > 1 ? 'en' : ''}`} style={{ marginTop: 14 }} onPress={() => setShowPast((v) => !v)} />}

        {shown.map((w) => {
          const idx = weeks.indexOf(w);
          const days = Array.from({ length: 7 }, (_, i) => addDays(w.start, i));
          const isCur = idx === cur;
          return (
            <View key={w.start} style={{ marginTop: 22 }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
                <View>
                  <Kicker color={isCur ? colors.accent : colors.muted}>{isCur ? 'Deze week' : `Week ${idx + 1}`} · {fmtShort(w.start)} – {fmtShort(addDays(w.start, 6))}</Kicker>
                  <Heading size={28}>{PHASE_LABEL[w.phase]} · {w.targetKm} km</Heading>
                </View>
                {isCur && <Chip tone="lime" label="nu" />}
              </View>
              <View style={{ marginTop: 6, marginBottom: 10 }}><Bar value={w.targetKm} max={peak} color={isCur ? colors.accent : colors.accentSoft} /></View>
              {days.map((d, di) => {
                const list = sessionsByDate[d] ?? [];
                if (list.length === 0) return null;
                return list.map((x) => {
                  const done = !!logs[`${x.origDate}|${x.type}`];
                  return (
                    <View key={x.type + x.origDate} style={[s.row, d === today && { borderColor: colors.accent, borderWidth: 2 }]}>
                      <View style={s.dayBox}><Text style={s.dayName}>{weekdayShort((di + 1) % 7)}</Text><Text style={s.dayNum}>{d.slice(8)}</Text></View>
                      <Pressable style={{ flex: 1 }} onPress={() => router.push(`/training/${x.origDate}?type=${x.type}`)}>
                        <Text style={s.title}>{x.type === 'strength' ? 'Kracht' : TYPE_LABEL[x.type]}{done ? '  ✓' : ''}</Text>
                        <Text style={s.muted}>{x.type === 'strength' ? x.note : `${x.km} km`}</Text>
                      </Pressable>
                      {x.type !== 'race' && <Pressable onPress={() => setMoving(x)} accessibilityRole="button"><Text style={s.move}>Verplaats</Text></Pressable>}
                    </View>
                  );
                });
              })}
              <Text style={[s.muted, { marginTop: 6 }]}>Rust: {days.filter((d) => !(sessionsByDate[d] ?? []).length).map((d) => weekdayShort((days.indexOf(d) + 1) % 7)).join(', ') || '—'}</Text>
            </View>
          );
        })}

        {last < weeks.length && <Pill solid label="Toon 4 weken meer" style={{ marginTop: 22 }} onPress={() => setExtra((e) => e + 1)} />}
      </ScrollView>

      <Modal visible={!!moving} transparent animationType="slide" onRequestClose={() => setMoving(null)}>
        <View style={s.sheetWrap}>
          <View style={s.sheet}>
            <Heading size={28}>Verplaats naar</Heading>
            {moveDays.map((d) => <Pill key={d} label={prettyDate(d)} style={{ marginTop: 8 }} onPress={() => { moving && moveSession(moving, d); setMoving(null); }} />)}
            <Pill label="Annuleren" style={{ marginTop: 14 }} onPress={() => setMoving(null)} />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 13, marginTop: 3, lineHeight: 18 },
  cardTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  checkTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  src: { color: colors.accentSoft, fontSize: 12, marginTop: 3, lineHeight: 16, fontStyle: 'italic' },
  chev: { color: colors.muted, fontSize: 18 },
  badge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 16, padding: 10, marginTop: 8, borderWidth: 1, borderColor: colors.line },
  dayBox: { width: 44, height: 46, borderRadius: 12, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line },
  dayName: { color: colors.muted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  dayNum: { color: colors.text, fontSize: 16, fontWeight: '800', marginTop: -1 },
  title: { color: colors.text, fontSize: 15, fontWeight: '700' },
  move: { color: colors.accent, fontWeight: '800', padding: 8, fontSize: 13 },
  sheetWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(8,42,30,0.45)' },
  sheet: { backgroundColor: colors.bg, padding: 20, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '88%', width: '100%', maxWidth: 480, alignSelf: 'center' },
});
