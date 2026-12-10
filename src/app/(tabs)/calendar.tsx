import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AgendaEvent, busyShare, dayCapacity, eventsOn, fmtMin, toMin } from '@/domain/agenda';
import { needMinutes } from '@/domain/agendaFit';
import { keyOf } from '@/domain/progress';
import { addDays, addMonths, dayNum, monthGrid, monthTitle, tinyLabel, TYPE_COLOR, weekDays, weekTitle } from '@/lib/calendar';
import { estMinutes, fmtDur } from '@/lib/coachText';
import { prettyDate, todayIso } from '@/lib/dates';
import { amountText, TYPE_LABEL } from '@/lib/describe';
import { Placed, usePlan } from '@/state/PlanContext';
import { Card, Heading, Kicker, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';

type Mode = 'maand' | 'week' | 'dag';
const HOUR = 44; // px per hour in the day timeline
const WD = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];

/** Calendar: the plan per month, week or day, next to the person's own agenda. Tap a training to move it. */
export default function CalendarScreen() {
  const { sessionsByDate, agenda, moveSession, resetMove, goal, logs } = usePlan();
  const today = todayIso();
  const [mode, setMode] = useState<Mode>('week');
  const [cursor, setCursor] = useState(today);
  const [sel, setSel] = useState<Placed | null>(null);
  const [moving, setMoving] = useState<Placed | null>(null);

  const runs = (d: string) => (sessionsByDate[d] ?? []).filter((x) => x.type !== 'rest');
  const events = (d: string): AgendaEvent[] => (agenda ? eventsOn(d, agenda.events) : []);
  const done = (x: Placed) => !!logs[keyOf(x)];

  // Move mode: the same week as the planned day, not in the past, not after the race.
  const allowed = useMemo(() => {
    if (!moving) return new Map<string, 'ok' | 'tight'>();
    const need = needMinutes(moving, estMinutes);
    return new Map(weekDays(moving.origDate).filter((d) => d >= today && d <= goal.raceDate && d !== moving.date)
      .map((d) => {
        const clash = moving.type !== 'strength' && (sessionsByDate[d] ?? []).some((x) => x.type !== 'rest' && x.type !== 'strength');
        return [d, !clash && (!agenda || dayCapacity(d, agenda) >= need) ? 'ok' as const : 'tight' as const];
      }));
  }, [moving, agenda, today, goal.raceDate, sessionsByDate]);

  const tapDay = (d: string) => {
    if (moving) { if (allowed.has(d)) { moveSession(moving, d); setMoving(null); setSel(null); } return; }
    setCursor(d); setMode('dag');
  };
  const step = (n: number) => setCursor((c) => (mode === 'maand' ? addMonths(c, n) : addDays(c, mode === 'week' ? 7 * n : n)));
  const title = mode === 'maand' ? monthTitle(cursor) : mode === 'week' ? weekTitle(cursor) : prettyDate(cursor);

  const dayTint = (d: string) => (moving ? (allowed.get(d) === 'ok' ? s.allowOk : allowed.get(d) === 'tight' ? s.allowTight : s.dim) : null);

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
        <Kicker style={{ paddingRight: 104 }}>Kalender{agenda ? ' · met je agenda' : ''}</Kicker>
        <Heading size={40}>{title}</Heading>

        <View style={s.row}>
          {(['maand', 'week', 'dag'] as Mode[]).map((m) => <Pill key={m} label={m[0].toUpperCase() + m.slice(1)} active={mode === m} onPress={() => setMode(m)} style={s.seg} />)}
        </View>
        <View style={[s.row, { justifyContent: 'space-between' }]}>
          <Pill label="‹" a11y="Vorige" onPress={() => step(-1)} style={s.nav} />
          <Pill label="Vandaag" onPress={() => setCursor(today)} style={{ paddingHorizontal: 16, paddingVertical: 8 }} />
          <Pill label="›" a11y="Volgende" onPress={() => step(1)} style={s.nav} />
        </View>

        {!agenda && (
          <Pressable onPress={() => router.push('/settings/agenda')} accessibilityRole="button">
            <Text style={s.hint}>Tip: importeer je eigen agenda, dan past je schema zich aan je afspraken aan ›</Text>
          </Pressable>
        )}

        {moving && (
          <Card style={{ marginTop: 10, borderColor: colors.ok, borderWidth: 2 }}>
            <Text style={s.bold}>Kies een dag voor: {TYPE_LABEL[moving.type]}</Text>
            <Text style={s.muted}>Groen: genoeg tijd. Oranje: je agenda is daar vol of er staat al een loop. Alleen dagen uit dezelfde week, zodat de opbouw klopt.</Text>
            <Pill label="Annuleer verplaatsen" style={{ marginTop: 8 }} onPress={() => setMoving(null)} />
          </Card>
        )}

        {mode === 'maand' && (
          <View style={{ marginTop: 12 }}>
            <View style={s.gridRow}>{WD.map((w) => <Text key={w} style={s.wd}>{w}</Text>)}</View>
            {monthGrid(cursor).map((row) => (
              <View key={row[0]} style={s.gridRow}>
                {row.map((d) => {
                  const out = d.slice(0, 7) !== cursor.slice(0, 7);
                  const share = agenda ? busyShare(d, agenda) : 0;
                  return (
                    <Pressable key={d} onPress={() => tapDay(d)} accessibilityRole="button" accessibilityLabel={prettyDate(d)} style={[s.cell, out && { opacity: 0.45 }, d === today && s.todayCell, dayTint(d)]}>
                      <Text style={[s.num, d === goal.raceDate && { color: colors.danger }]}>{dayNum(d)}{d === goal.raceDate ? ' ⚑' : ''}</Text>
                      {runs(d).slice(0, 2).map((x) => <View key={x.type} style={[s.dot, { backgroundColor: TYPE_COLOR[x.type].bg }]}><Text style={[s.dotTxt, { color: TYPE_COLOR[x.type].fg }]} numberOfLines={1}>{logs[keyOf(x)] ? '✓' : ''}{tinyLabel(x, x.fit?.short)}{x.fit?.noTime ? '!' : ''}</Text></View>)}
                      {share > 0 && <View style={s.busyTrack}><View style={[s.busyFill, { width: `${Math.round(share * 100)}%` }]} /></View>}
                    </Pressable>
                  );
                })}
              </View>
            ))}
            <View style={[s.row, { gap: 6 }]}>
              {(['easy', 'long', 'tempo', 'interval', 'strength'] as const).map((t) => <View key={t} style={[s.dot, { backgroundColor: TYPE_COLOR[t].bg }]}><Text style={[s.dotTxt, { color: TYPE_COLOR[t].fg }]}>{{ easy: '8k rustig', long: 'L lang', tempo: 'T tempo', interval: 'I interval', strength: 'Kr kracht' }[t]}</Text></View>)}
            </View>
            <Text style={[s.muted, { marginTop: 6 }]}>Grijze balk: hoe vol je agenda die dag is. Tik op een dag voor de details.</Text>
          </View>
        )}

        {mode === 'week' && weekDays(cursor).map((d) => (
          <View key={d} style={[s.weekRow, d === today && s.todayRow, dayTint(d)]}>
            <Pressable onPress={() => tapDay(d)} style={{ width: 62 }} accessibilityRole="button" accessibilityLabel={`Dag ${prettyDate(d)}`}>
              <Text style={s.wdBig}>{WD[(new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7]}</Text>
              <Text style={s.numBig}>{dayNum(d)}</Text>
            </Pressable>
            <View style={{ flex: 1, gap: 6 }}>
              {runs(d).map((x) => (
                <Pressable key={x.type} onPress={() => (moving ? tapDay(d) : setSel(x))} accessibilityRole="button" accessibilityLabel={`${TYPE_LABEL[x.type]} ${prettyDate(x.date)}`} style={[s.wCard, { borderLeftColor: TYPE_COLOR[x.type].bg }]}>
                  <Text style={s.bold}>{done(x) ? '✓ ' : ''}{x.type === 'strength' ? 'Kracht' : TYPE_LABEL[x.type]} · {x.fit?.short ? `${x.fit.short} min` : x.type === 'strength' ? `${estMinutes(x)} min` : amountText(x)}</Text>
                  <Text style={s.muted}>{fitLine(x)}</Text>
                </Pressable>
              ))}
              {!runs(d).length && <Text style={s.muted}>Rust</Text>}
              {events(d).map((e) => <Text key={e.id} style={s.event} numberOfLines={1}>{e.allDay ? 'Hele dag' : `${e.start.slice(11)}–${e.end.slice(11)}`} · {e.title}</Text>)}
            </View>
            {moving && allowed.has(d) && <Pressable onPress={() => tapDay(d)} accessibilityRole="button" accessibilityLabel={`Verplaats naar ${prettyDate(d)}`} style={StyleSheet.absoluteFill} />}
          </View>
        ))}

        {mode === 'dag' && <DayView date={cursor} runs={runs(cursor)} events={events(cursor)} window={agenda?.window} onSelect={setSel} done={done} />}
      </ScrollView>

      {sel && !moving && (
        <View style={s.sheet}>
          <Text style={s.sheetTitle}>{sel.type === 'strength' ? 'Krachttraining' : TYPE_LABEL[sel.type]} · {prettyDate(sel.date)}</Text>
          <Text style={s.muted}>{sel.type === 'strength' ? `${estMinutes(sel)} min` : amountText(sel)}{sel.fit?.slot ? ` · voorstel ${fmtMin(sel.fit.slot.from)}–${fmtMin(sel.fit.slot.to)}` : ''}</Text>
          {notes(sel).map((n) => <Text key={n} style={[s.muted, { color: colors.warn }]}>{n}</Text>)}
          <View style={[s.row, { marginTop: 10 }]}>
            <Pill solid label="Details" style={s.act} onPress={() => { setSel(null); router.push(`/training/${sel.date}`); }} />
            {sel.type !== 'race' && sel.date >= today && <Pill label="Verplaats" style={s.act} onPress={() => setMoving(sel)} />}
            {sel.manual && <Pill label="Zet terug" style={s.act} onPress={() => { resetMove(sel); setSel(null); }} />}
          </View>
          <Pill label="Sluiten" style={{ marginTop: 8 }} onPress={() => setSel(null)} />
        </View>
      )}
    </SafeAreaView>
  );
}

/** One line on how the training sits in the agenda. */
function fitLine(x: Placed): string {
  const f = x.fit;
  const parts = [f?.slot ? `${fmtMin(f.slot.from)}–${fmtMin(f.slot.to)}` : `${fmtDur(estMinutes(x))}`];
  if (x.manual) parts.push('zelf verplaatst');
  else if (f?.auto) parts.push('verplaatst door je agenda');
  if (f?.short) parts.push(`ingekort tot ${f.short} min`);
  if (f?.noTime) parts.push('geen tijd deze week');
  if (f?.conflict) parts.push('je agenda is hier vol');
  return parts.join(' · ');
}
function notes(x: Placed): string[] {
  const f = x.fit; const out: string[] = [];
  if (f?.auto && !x.manual) out.push(`Verplaatst van ${prettyDate(x.origDate)} omdat je agenda daar vol zit.`);
  if (f?.short) out.push(`Ingekort tot ${f.short} minuten: meer tijd vond de app niet deze week.`);
  if (f?.noTime) out.push('Deze week is er nergens genoeg tijd. Verplaats zelf, of sla over.');
  if (f?.conflict) out.push('Op deze dag laat je agenda geen tijd vrij.');
  return out;
}

/** Timeline for one day: agenda blocks in grey, the training on its suggested slot. */
function DayView({ date, runs, events, window, onSelect, done }: { date: string; runs: Placed[]; events: AgendaEvent[]; window?: { from: string; to: string }; onSelect: (x: Placed) => void; done: (x: Placed) => boolean }) {
  const start = Math.min(6 * 60, window ? toMin(window.from) : 360); const end = Math.max(22 * 60, window ? toMin(window.to) : 1320);
  const y = (m: number) => ((Math.max(start, Math.min(end, m)) - start) / 60) * HOUR;
  const allDay = events.filter((e) => e.allDay); const timed = events.filter((e) => !e.allDay);
  const minOf = (t: string, edge: 'start' | 'end') => (t.slice(0, 10) < date ? 0 : t.slice(0, 10) > date ? 1440 : toMin(t.slice(11)) || (edge === 'end' ? 1440 : 0));
  const hours = Array.from({ length: Math.floor((end - start) / 60) + 1 }, (_, i) => start + i * 60);
  return (
    <View style={{ marginTop: 12 }}>
      {allDay.map((e) => <Text key={e.id} style={s.event}>Hele dag · {e.title}</Text>)}
      {runs.filter((x) => !x.fit?.slot).map((x) => (
        <Pressable key={x.type} onPress={() => onSelect(x)} style={[s.wCard, { borderLeftColor: TYPE_COLOR[x.type].bg, marginTop: 6 }]}>
          <Text style={s.bold}>{done(x) ? '✓ ' : ''}{x.type === 'strength' ? 'Kracht' : TYPE_LABEL[x.type]} · {x.type === 'strength' ? `${estMinutes(x)} min` : amountText(x)}</Text>
          <Text style={s.muted}>{fitLine(x)}</Text>
        </Pressable>
      ))}
      {!runs.length && <Text style={[s.muted, { marginTop: 6 }]}>Rustdag: herstel hoort bij het schema.</Text>}
      <View style={{ height: y(end) + 10, marginTop: 10 }}>
        {hours.map((h) => (
          <View key={h} style={[s.hour, { top: y(h) }]}><Text style={s.hourTxt}>{fmtMin(h)}</Text></View>
        ))}
        {timed.map((e) => {
          const a = minOf(e.start, 'start'); const b = minOf(e.end, 'end');
          return <View key={e.id} style={[s.block, s.evBlock, { top: y(a), height: Math.max(18, y(b) - y(a)) }]}><Text style={s.evTxt} numberOfLines={2}>{fmtMin(a)} {e.title}</Text></View>;
        })}
        {runs.filter((x) => x.fit?.slot).map((x) => {
          const sl = x.fit!.slot!;
          return (
            <Pressable key={x.type} onPress={() => onSelect(x)} accessibilityRole="button" style={[s.block, { left: 110, top: y(sl.from), height: Math.max(24, y(sl.to) - y(sl.from)), backgroundColor: TYPE_COLOR[x.type].bg }]}>
              <Text style={{ color: TYPE_COLOR[x.type].fg, fontWeight: '800', fontSize: 13 }} numberOfLines={2}>{fmtMin(sl.from)} {x.type === 'strength' ? 'Kracht' : TYPE_LABEL[x.type]}{x.fit?.short ? ` · ${x.fit.short} min` : x.type === 'strength' ? '' : ` · ${amountText(x)}`}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  seg: { flex: 1, paddingVertical: 9 },
  nav: { paddingHorizontal: 18, paddingVertical: 8 },
  hint: { color: colors.accent, fontWeight: '700', fontSize: 14, marginTop: 12 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  bold: { color: colors.text, fontSize: 15, fontWeight: '800' },
  gridRow: { flexDirection: 'row', gap: 3, marginBottom: 3 },
  wd: { flex: 1, textAlign: 'center', color: colors.muted, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
  cell: { flex: 1, minHeight: 74, backgroundColor: colors.card, borderRadius: 10, padding: 3, gap: 2, overflow: 'hidden' },
  todayCell: { borderWidth: 2, borderColor: colors.highlight },
  num: { fontSize: 12, fontWeight: '800', color: colors.text, marginLeft: 2 },
  dot: { borderRadius: 5, paddingHorizontal: 3, paddingVertical: 1 },
  dotTxt: { fontSize: 11, fontWeight: '800', textAlign: 'center' },
  busyTrack: { position: 'absolute', left: 3, right: 3, bottom: 3, height: 3, borderRadius: 2, backgroundColor: 'transparent' },
  busyFill: { height: 3, borderRadius: 2, backgroundColor: '#8A978F' },
  allowOk: { backgroundColor: '#DDF3E4', borderWidth: 2, borderColor: colors.ok },
  allowTight: { backgroundColor: '#FCEBD3', borderWidth: 2, borderColor: colors.warn },
  dim: { opacity: 0.35 },
  weekRow: { flexDirection: 'row', gap: 10, paddingVertical: 10, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: colors.line, borderRadius: 12, marginTop: 4 },
  todayRow: { backgroundColor: '#F6FBE6' },
  wdBig: { color: colors.muted, fontSize: 12, fontWeight: '800', textTransform: 'uppercase' },
  numBig: { color: colors.text, fontSize: 28, fontFamily: 'BarlowCondensed_800ExtraBold_Italic' },
  wCard: { backgroundColor: colors.card, borderRadius: 12, padding: 10, borderLeftWidth: 5 },
  event: { color: colors.muted, fontSize: 13, backgroundColor: '#EEF1EF', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, overflow: 'hidden' },
  hour: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderTopColor: colors.line },
  hourTxt: { color: colors.muted, fontSize: 11, marginTop: 1 },
  block: { position: 'absolute', right: 0, borderRadius: 10, padding: 6, overflow: 'hidden' },
  evBlock: { left: 46, right: 0, backgroundColor: '#DCE2DE', borderLeftWidth: 4, borderLeftColor: '#8A978F' },
  evTxt: { color: colors.text, fontSize: 12 },
  sheet: { position: 'absolute', left: 12, right: 12, bottom: 12, backgroundColor: colors.bg, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: colors.line, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 14, elevation: 8 },
  sheetTitle: { color: colors.text, fontSize: 17, fontWeight: '800' },
  act: { flex: 1, paddingVertical: 10 },
});
