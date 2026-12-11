import { router } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AgendaEvent, busyShare, dayCapacity, eventsOn, fmtMin, toMin } from '@/domain/agenda';
import { needMinutes } from '@/domain/agendaFit';
import { keyOf } from '@/domain/progress';
import { addDays, addMonths, dayNum, monthGrid, monthTitle, tinyLabel, TYPE_COLOR, weekDays, weekTitle } from '@/lib/calendar';
import { estMinutes, PHASE_LABEL } from '@/lib/coachText';
import { prettyDate, todayIso } from '@/lib/dates';
import { amountText, TYPE_LABEL } from '@/lib/describe';
import { Placed, usePlan } from '@/state/PlanContext';
import { Bar, Heading, IconButton, Kicker, Pill } from '@/ui/components';
import { TabIcon } from '@/ui/icons';
import { TAB_SPACE } from '@/ui/TabBar';
import { Dropdown } from '@/ui/Dropdown';
import { More, MoreText } from '@/ui/More';
import { colors, shadow } from '@/ui/theme';

type Mode = 'maand' | 'week' | 'dag';
type ViewRef = React.ComponentRef<typeof View>;
type Rect = { d: string; x: number; y: number; w: number; h: number };
const HOUR = 44; // px per hour in the day timeline
const WD = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];
const MODES: { value: Mode; label: string }[] = [{ value: 'maand', label: 'Maand' }, { value: 'week', label: 'Week' }, { value: 'dag', label: 'Dag' }];
const noSelect = (Platform.OS === 'web' ? { userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' } : {}) as ViewStyle;
const label = (x: Placed) => (x.type === 'strength' ? 'Kracht' : TYPE_LABEL[x.type]);
const amount = (x: Placed) => (x.fit?.short ? `${x.fit.short} min` : x.type === 'strength' ? `${estMinutes(x)} min` : amountText(x));

/**
 * Schema: the plan as a calendar (month, week or day) next to the person's own agenda.
 * Swipe left/right for the next/previous period, hold a training and drag it to another day.
 */
export default function SchemaScreen() {
  const { weeks, sessionsByDate, agenda, moveSession, resetMove, goal, logs } = usePlan();
  const today = todayIso();
  const [mode, setMode] = useState<Mode>('week');
  const [cursor, setCursor] = useState(today);
  const [sel, setSel] = useState<Placed | null>(null);
  const [moving, setMoving] = useState<Placed | null>(null); // tap-to-move mode
  const [drag, setDrag] = useState<{ item: Placed; x: number; y: number; over?: string } | null>(null);
  const [openDays, setOpenDays] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState('');

  const runs = (d: string) => (sessionsByDate[d] ?? []).filter((x) => x.type !== 'rest');
  const events = (d: string): AgendaEvent[] => (agenda ? eventsOn(d, agenda.events) : []);
  const done = (x: Placed) => !!logs[keyOf(x)];
  const active = drag?.item ?? moving;

  // Where the active training may go: the same week, not in the past, not after the race.
  const allowed = useMemo(() => {
    if (!active) return new Map<string, 'ok' | 'tight'>();
    const need = needMinutes(active, estMinutes);
    return new Map(weekDays(active.origDate).filter((d) => d >= today && d <= goal.raceDate && d !== active.date)
      .map((d) => {
        const clash = active.type !== 'strength' && (sessionsByDate[d] ?? []).some((x) => x.type !== 'rest' && x.type !== 'strength');
        return [d, !clash && (!agenda || dayCapacity(d, agenda) >= need) ? 'ok' as const : 'tight' as const];
      }));
  }, [active, agenda, today, goal.raceDate, sessionsByDate]);

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t); }, [toast]);

  const canMove = (x: Placed) => x.type !== 'race' && x.date >= today;
  const place = (item: Placed, d: string | undefined) => {
    if (!d || d === item.date) return;
    if (allowed.has(d)) { moveSession(item, d); setToast(`${label(item)} staat nu op ${prettyDate(d)}`); }
    else setToast('Alleen naar een dag in dezelfde week, vanaf vandaag.');
  };
  const tapDay = (d: string) => {
    if (moving) { if (allowed.has(d)) { place(moving, d); setMoving(null); setSel(null); } return; }
    setCursor(d); setMode('dag');
  };
  const step = (n: number) => setCursor((c) => (mode === 'maand' ? addMonths(c, n) : addDays(c, mode === 'week' ? 7 * n : n)));
  const title = mode === 'maand' ? monthTitle(cursor) : mode === 'week' ? weekTitle(cursor) : prettyDate(cursor);
  const dayTint = (d: string) => (active ? (allowed.get(d) === 'ok' ? s.allowOk : allowed.get(d) === 'tight' ? s.allowTight : d === active.date ? null : s.dim) : null);

  // ---- Gestures: horizontal swipe changes the period, a long press starts dragging a training ----
  const rootRef = useRef<ViewRef>(null);
  const dayRefs = useRef(new Map<string, ViewRef>());
  const rects = useRef<Rect[]>([]);
  const origin = useRef({ x: 0, y: 0 });
  const dragRef = useRef<Placed | null>(null);
  const moved = useRef(false);
  const [swipeX] = useState(() => new Animated.Value(0));
  const live = useRef({ step, place });
  useEffect(() => { live.current = { step, place }; });
  const startDrag = (x: Placed) => {
    if (!canMove(x)) { setToast(x.type === 'race' ? 'De wedstrijd ligt vast.' : 'Voorbije trainingen verplaats je niet meer.'); return; }
    dragRef.current = x; moved.current = false; rects.current = [];
    rootRef.current?.measureInWindow((ox: number, oy: number) => { origin.current = { x: ox, y: oy }; });
    dayRefs.current.forEach((v, d) => v.measureInWindow((x2: number, y2: number, w: number, h: number) => rects.current.push({ d, x: x2, y: y2, w, h })));
    setSel(null); setMoving(null);
    setDrag({ item: x, x: -999, y: -999 });
  };
  const endDrag = () => { dragRef.current = null; setDrag(null); };
  // A long press without moving: open the details sheet instead.
  const pressOut = (x: Placed) => setTimeout(() => { if (dragRef.current && !moved.current) { endDrag(); setSel(x); } }, 0);

  // Refs are only read inside the gesture callbacks, never while rendering.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() => {
    const hit = (x: number, y: number) => rects.current.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h)?.d;
    const stop = () => { dragRef.current = null; setDrag(null); };
    return PanResponder.create({
    onMoveShouldSetPanResponderCapture: () => !!dragRef.current,
    onMoveShouldSetPanResponder: (_, g) => !dragRef.current && Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
    onPanResponderGrant: () => { if (dragRef.current) moved.current = true; },
    onPanResponderMove: (_, g) => {
      if (dragRef.current) setDrag({ item: dragRef.current, x: g.moveX - origin.current.x, y: g.moveY - origin.current.y, over: hit(g.moveX, g.moveY) });
      else swipeX.setValue(g.dx * 0.6);
    },
    onPanResponderRelease: (_, g) => {
      if (dragRef.current) { const item = dragRef.current; stop(); live.current.place(item, hit(g.moveX, g.moveY)); return; }
      if (g.dx < -60) live.current.step(1); else if (g.dx > 60) live.current.step(-1);
      Animated.spring(swipeX, { toValue: 0, useNativeDriver: false, speed: 30 }).start();
    },
    onPanResponderTerminate: () => { stop(); Animated.spring(swipeX, { toValue: 0, useNativeDriver: false }).start(); },
    onPanResponderTerminationRequest: () => !dragRef.current,
    });
  });

  const dayRef = (d: string) => (v: ViewRef | null) => { if (v) dayRefs.current.set(d, v); else dayRefs.current.delete(d); };
  const dragProps = (x: Placed) => ({ onLongPress: () => startDrag(x), delayLongPress: 350, onPressOut: () => pressOut(x) });

  // Week summary (planned vs done) for the week on screen.
  const wk = weeks.find((w) => w.start <= cursor && cursor < addDays(w.start, 7));
  const wkIdx = wk ? weeks.indexOf(wk) : -1;
  const wkDone = wk ? Object.values(logs).filter((l) => l.date >= wk.start && l.date < addDays(wk.start, 7)).reduce((a, l) => a + l.km, 0) : 0;

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <View ref={rootRef} style={{ flex: 1 }} collapsable={false} {...pan.panHandlers}>
        <ScrollView scrollEnabled={!drag} contentContainerStyle={{ padding: 20, paddingBottom: TAB_SPACE + 40 }} showsVerticalScrollIndicator={false}>
          <Kicker style={{ paddingRight: 104 }}>{wk ? `Week ${wkIdx + 1} van ${weeks.length} · ${wk.phase === 'start' ? 'Start to Run' : PHASE_LABEL[wk.phase]}` : goal.name}</Kicker>
          <Heading size={30}>{title}</Heading>

          <View style={[s.row, { alignItems: 'center', zIndex: 20 }]}>
            <IconButton a11y="Vorige" onPress={() => step(-1)}><TabIcon name="back" color={colors.text} size={18} /></IconButton>
            <Pill label="Vandaag" onPress={() => setCursor(today)} style={s.nav} />
            <IconButton a11y="Volgende" onPress={() => step(1)}><TabIcon name="chevron" color={colors.text} size={18} /></IconButton>
            <View style={{ flex: 1 }} />
            <Dropdown value={mode} options={MODES} onChange={setMode} a11y="Weergave: maand, week of dag" />
          </View>

          {moving && (
            <View style={s.moveBar}>
              <Text style={[s.bold, { flex: 1 }]}>Tik een groene dag voor {label(moving).toLowerCase()}</Text>
              <Pill label="Stop" onPress={() => setMoving(null)} style={s.nav} />
            </View>
          )}

          <Animated.View style={{ transform: [{ translateX: swipeX }] }}>
            {mode !== 'maand' && wk && (
              <View style={s.strip}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={s.bold}>{Math.round(wkDone)} / {wk.targetKm} km</Text>
                  <Text style={s.muted}>{wk.sessions.filter((x) => x.type !== 'rest' && !!logs[keyOf(x)]).length} / {wk.sessions.filter((x) => x.type !== 'rest').length} gedaan</Text>
                </View>
                <View style={{ marginTop: 6 }}><Bar value={wkDone} max={Math.max(1, wk.targetKm)} color={colors.accent} /></View>
              </View>
            )}

            {mode === 'maand' && (
              <View style={{ marginTop: 12 }}>
                <View style={s.gridRow}>{WD.map((w) => <Text key={w} style={s.wd}>{w}</Text>)}</View>
                {monthGrid(cursor).map((row) => (
                  <View key={row[0]} style={s.gridRow}>
                    {row.map((d) => {
                      const out = d.slice(0, 7) !== cursor.slice(0, 7);
                      const share = agenda ? busyShare(d, agenda) : 0;
                      const main = runs(d).find((x) => x.type !== 'strength') ?? runs(d)[0];
                      const isOver = drag?.over === d;
                      return (
                        <Pressable key={d} ref={dayRef(d)} onPress={() => tapDay(d)} {...(main ? dragProps(main) : {})} accessibilityRole="button" accessibilityLabel={prettyDate(d)}
                          style={[s.cell, noSelect, out && { opacity: 0.45 }, d === today && s.todayCell, dayTint(d), isOver && s.over]}>
                          <Text style={[s.num, d === goal.raceDate && { color: colors.danger }]}>{dayNum(d)}{d === goal.raceDate ? ' ⚑' : ''}</Text>
                          {runs(d).slice(0, 2).map((x) => <View key={x.type} style={[s.dot, { backgroundColor: TYPE_COLOR[x.type].bg }]}><Text style={[s.dotTxt, { color: TYPE_COLOR[x.type].fg }]} numberOfLines={1}>{done(x) ? '✓' : ''}{tinyLabel(x, x.fit?.short)}{x.fit?.noTime ? '!' : ''}</Text></View>)}
                          {share > 0 && <View style={s.busyTrack}><View style={[s.busyFill, { width: `${Math.round(share * 100)}%` }]} /></View>}
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
                <More label="Legende" style={{ marginTop: 8 }}>
                  <View style={[s.row, { gap: 6, marginTop: 0 }]}>
                    {(['easy', 'long', 'tempo', 'interval', 'strength'] as const).map((t) => <View key={t} style={[s.dot, { backgroundColor: TYPE_COLOR[t].bg }]}><Text style={[s.dotTxt, { color: TYPE_COLOR[t].fg }]}>{{ easy: '8k rustig', long: 'L lang', tempo: 'T tempo', interval: 'I interval', strength: 'Kr kracht' }[t]}</Text></View>)}
                  </View>
                  <MoreText style={{ marginTop: 6 }}>Grijze balk onderaan: hoe vol je agenda die dag is. ✓ = gedaan, ! = geen tijd gevonden.</MoreText>
                </More>
              </View>
            )}

            {mode === 'week' && weekDays(cursor).map((d) => {
              const evs = events(d);
              const isOver = drag?.over === d;
              return (
                <View key={d} ref={dayRef(d)} collapsable={false} style={[s.weekRow, d === today && s.todayRow, dayTint(d), isOver && s.over]}>
                  <Pressable onPress={() => tapDay(d)} style={[s.cap, d === today && s.capToday]} accessibilityRole="button" accessibilityLabel={`Dag ${prettyDate(d)}`}>
                    <Text style={[s.wdBig, d === today && { color: colors.bg, opacity: 0.8 }]}>{WD[(new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7]}</Text>
                    <Text style={[s.numBig, d === today && { color: colors.bg }]}>{dayNum(d)}</Text>
                  </Pressable>
                  <View style={{ flex: 1, gap: 6 }}>
                    {runs(d).map((x) => (
                      <Pressable key={x.type} onPress={() => (moving ? tapDay(d) : setSel(x))} {...dragProps(x)} accessibilityRole="button" accessibilityHint="Houd vast om te verslepen"
                        accessibilityLabel={`${label(x)} ${prettyDate(x.date)}`}
                        style={({ pressed }) => [s.wCard, noSelect, pressed && { opacity: 0.8 }, drag?.item === x && { opacity: 0.35 }]}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <View style={[s.typeDot, { backgroundColor: TYPE_COLOR[x.type].bg }]} />
                          <Text style={[s.bold, { flex: 1 }]} numberOfLines={1}>{label(x)}</Text>
                          <Text style={s.amount}>{done(x) ? '✓ ' : ''}{amount(x)}</Text>
                        </View>
                        {(x.fit?.slot || x.manual || x.fit?.auto || x.fit?.noTime || x.fit?.conflict) && <Text style={s.muted} numberOfLines={1}>{badge(x)}</Text>}
                      </Pressable>
                    ))}
                    {!runs(d).length && <Text style={[s.muted, { paddingVertical: 6 }]}>Rust</Text>}
                    {evs.length > 0 && (
                      <Pressable onPress={() => setOpenDays((o) => ({ ...o, [d]: !o[d] }))} accessibilityRole="button" hitSlop={6}>
                        <Text style={s.evChip}>{evs.length} {evs.length === 1 ? 'afspraak' : 'afspraken'} {openDays[d] ? '▴' : '▾'}</Text>
                      </Pressable>
                    )}
                    {openDays[d] && evs.map((e) => <Text key={e.id} style={s.event} numberOfLines={1}>{e.allDay ? 'Hele dag' : `${e.start.slice(11)}–${e.end.slice(11)}`} · {e.title}</Text>)}
                  </View>
                  {moving && allowed.has(d) && <Pressable onPress={() => tapDay(d)} accessibilityRole="button" accessibilityLabel={`Verplaats naar ${prettyDate(d)}`} style={StyleSheet.absoluteFill} />}
                </View>
              );
            })}

            {mode === 'dag' && <DayView date={cursor} runs={runs(cursor)} events={events(cursor)} window={agenda?.window} onSelect={setSel} done={done} />}

            <Text style={[s.muted, { marginTop: 14, textAlign: 'center' }]}>Swipe voor {mode === 'maand' ? 'een andere maand' : mode === 'week' ? 'een andere week' : 'een andere dag'}{mode !== 'dag' ? ' · houd een training vast om te verslepen' : ''}</Text>
            {!agenda && (
              <Pressable onPress={() => router.push('/settings/agenda')} accessibilityRole="button" style={{ alignSelf: 'center', marginTop: 8 }}>
                <Text style={s.link}>＋ Agenda koppelen</Text>
              </Pressable>
            )}
          </Animated.View>
        </ScrollView>

        {drag && drag.x > -999 && (
          <View pointerEvents="none" style={[s.ghost, shadow, { left: drag.x - 80, top: drag.y - 28, borderColor: TYPE_COLOR[drag.item.type].bg }]}>
            <Text style={s.bold} numberOfLines={1}>{label(drag.item)} · {amount(drag.item)}</Text>
            <Text style={s.muted} numberOfLines={1}>{drag.over ? (allowed.has(drag.over) ? `→ ${prettyDate(drag.over)}` : 'Hier kan niet') : 'Sleep naar een groene dag'}</Text>
          </View>
        )}

        {toast ? <View pointerEvents="none" style={s.toast}><Text style={{ color: colors.bg, fontWeight: '600' }}>{toast}</Text></View> : null}
      </View>

      {sel && !moving && !drag && (
        <View style={[s.sheet, shadow]}>
          <Text style={s.sheetTitle}>{label(sel)} · {prettyDate(sel.date)}</Text>
          <Text style={s.muted}>{amount(sel)}{sel.fit?.slot ? ` · ${fmtMin(sel.fit.slot.from)}–${fmtMin(sel.fit.slot.to)}` : ''}</Text>
          {notes(sel).length > 0 && <More label="Waarom hier?" style={{ marginTop: 6 }}>{notes(sel).join(' ')}</More>}
          <View style={[s.row, { marginTop: 12 }]}>
            <Pill solid label="Details" style={s.act} onPress={() => { setSel(null); router.push(`/training/${sel.origDate}?type=${sel.type}`); }} />
            {canMove(sel) && <Pill label="Verplaats" style={s.act} onPress={() => { setMoving(sel); if (mode === 'dag') setMode('week'); }} />}
            {sel.manual && <Pill label="Zet terug" style={s.act} onPress={() => { resetMove(sel); setSel(null); setToast('Teruggezet naar de geplande dag.'); }} />}
          </View>
          <Pressable onPress={() => setSel(null)} accessibilityRole="button" style={{ alignSelf: 'center', marginTop: 10 }} hitSlop={8}><Text style={s.link}>Sluiten</Text></Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

/** Short status of how the training sits in the agenda. */
function badge(x: Placed): string {
  const f = x.fit; const parts: string[] = [];
  if (f?.slot) parts.push(`${fmtMin(f.slot.from)}–${fmtMin(f.slot.to)}`);
  if (x.manual) parts.push('verplaatst');
  else if (f?.auto) parts.push('aangepast aan agenda');
  if (f?.noTime) parts.push('geen tijd');
  if (f?.conflict) parts.push('agenda vol');
  return parts.join(' · ');
}
function notes(x: Placed): string[] {
  const f = x.fit; const out: string[] = [];
  if (f?.auto && !x.manual) out.push(`Verplaatst van ${prettyDate(x.origDate)} omdat je agenda daar vol zit.`);
  if (x.manual) out.push(`Zelf verplaatst van ${prettyDate(x.origDate)}.`);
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
      {allDay.map((e) => <Text key={e.id} style={[s.event, { marginTop: 4 }]}>Hele dag · {e.title}</Text>)}
      {runs.filter((x) => !x.fit?.slot).map((x) => (
        <Pressable key={x.type} onPress={() => onSelect(x)} accessibilityRole="button" style={[s.wCard, { marginTop: 6 }]}>
          <Text style={s.bold}>{done(x) ? '✓ ' : ''}{label(x)} · {amount(x)}</Text>
        </Pressable>
      ))}
      {!runs.length && <Text style={[s.bold, { marginTop: 6 }]}>Rustdag</Text>}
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
              <Text style={{ color: TYPE_COLOR[x.type].fg, fontWeight: '800', fontSize: 13 }} numberOfLines={2}>{fmtMin(sl.from)} {label(x)} · {amount(x)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  nav: { paddingHorizontal: 16, paddingVertical: 10 },
  link: { color: colors.accent, fontWeight: '600', fontSize: 14 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  bold: { color: colors.text, fontSize: 15, fontWeight: '600' },
  amount: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  typeDot: { width: 10, height: 10, borderRadius: 5 },
  strip: { marginTop: 14, backgroundColor: colors.surface, borderRadius: 22, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  moveBar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, backgroundColor: colors.okSoft, borderRadius: 20, padding: 10, paddingLeft: 14 },
  gridRow: { flexDirection: 'row', gap: 4, marginBottom: 4 },
  wd: { flex: 1, textAlign: 'center', color: colors.muted, fontSize: 12, fontWeight: '500' },
  cell: { flex: 1, minHeight: 76, backgroundColor: colors.surface, borderRadius: 14, padding: 4, gap: 2, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  todayCell: { borderWidth: 1.5, borderColor: colors.accent },
  num: { fontSize: 12, fontWeight: '600', color: colors.text, marginLeft: 2 },
  dot: { borderRadius: 6, paddingHorizontal: 3, paddingVertical: 1 },
  dotTxt: { fontSize: 11, fontWeight: '700', textAlign: 'center' },
  busyTrack: { position: 'absolute', left: 4, right: 4, bottom: 4, height: 3, borderRadius: 2 },
  busyFill: { height: 3, borderRadius: 2, backgroundColor: colors.busy },
  allowOk: { backgroundColor: colors.okSoft, borderWidth: 1.5, borderColor: colors.ok },
  allowTight: { backgroundColor: colors.warnSoft, borderWidth: 1.5, borderColor: colors.warn },
  over: { borderWidth: 2, borderColor: colors.accent },
  dim: { opacity: 0.35 },
  weekRow: { flexDirection: 'row', gap: 10, paddingVertical: 4, borderRadius: 26, marginTop: 6, minHeight: 64 },
  todayRow: {},
  cap: { width: 50, borderRadius: 999, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
  capToday: { backgroundColor: colors.text, borderColor: colors.text },
  wdBig: { color: colors.muted, fontSize: 12, fontWeight: '500' },
  numBig: { color: colors.text, fontSize: 19, fontWeight: '600', marginTop: 1 },
  wCard: { backgroundColor: colors.surface, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  evChip: { color: colors.muted, fontSize: 12, fontWeight: '500', paddingLeft: 4 },
  event: { color: colors.muted, fontSize: 13, backgroundColor: colors.card, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5, overflow: 'hidden' },
  hour: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderTopColor: colors.line },
  hourTxt: { color: colors.muted, fontSize: 11, marginTop: 1 },
  block: { position: 'absolute', right: 0, borderRadius: 10, padding: 6, overflow: 'hidden' },
  evBlock: { left: 46, right: 0, backgroundColor: colors.card, borderLeftWidth: 3, borderLeftColor: colors.busy },
  evTxt: { color: colors.text, fontSize: 12 },
  ghost: { position: 'absolute', width: 170, backgroundColor: colors.surface, borderRadius: 18, padding: 12, borderWidth: 2, opacity: 0.96 },
  toast: { position: 'absolute', left: 24, right: 24, bottom: TAB_SPACE - 10, backgroundColor: colors.text, borderRadius: 999, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center' },
  sheet: { position: 'absolute', left: 12, right: 12, bottom: TAB_SPACE - 14, backgroundColor: colors.surface, borderRadius: 30, padding: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  sheetTitle: { color: colors.text, fontSize: 18, fontWeight: '600', letterSpacing: -0.3 },
  act: { flex: 1, paddingVertical: 10 },
});
