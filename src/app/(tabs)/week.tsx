import { router } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { keyOf } from '@/domain/progress';
import { extrasOn, extraType } from '@/lib/extraRuns';
import { useRemembered } from '@/lib/useRemembered';
import { addDays, addMonths, dayNum, monthGrid, monthTitle, tinyLabel, TYPE_COLOR, weekDays, weekTitle } from '@/lib/calendar';
import { estMinutes, PHASE_LABEL } from '@/lib/coachText';
import { prettyDate, todayIso } from '@/lib/dates';
import { amountText, asDone, TYPE_LABEL } from '@/lib/describe';
import { RunLog } from '@/domain/types';
import { Placed, usePlan } from '@/state/PlanContext';
import { LogModal } from '@/ui/LogModal';
import { Bar, Heading, IconButton, Kicker, Pill } from '@/ui/components';
import { TabIcon } from '@/ui/icons';
import { TAB_SPACE } from '@/ui/TabBar';
import { Tile, TileGrid, TileLabel, TileSub, TileValue } from '@/ui/Tile';
import { Dropdown } from '@/ui/Dropdown';
import { More, MoreText } from '@/ui/More';
import { colors, nested, shadow } from '@/ui/theme';

type Mode = 'maand' | 'week' | 'dag';
type ViewRef = React.ComponentRef<typeof View>;
type Rect = { d: string; x: number; y: number; w: number; h: number };
const WD = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];
const MODES: { value: Mode; label: string }[] = [{ value: 'maand', label: 'Maand' }, { value: 'week', label: 'Week' }, { value: 'dag', label: 'Dag' }];
const noSelect = (Platform.OS === 'web' ? { userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' } : {}) as ViewStyle;
const label = (x: Placed) => (x.type === 'strength' ? 'Kracht' : TYPE_LABEL[x.type]);
const amount = (x: Placed) => (x.type === 'strength' ? `${estMinutes(x)} min` : amountText(x));

/**
 * Schema: the plan as a calendar (month, week or day).
 * Swipe left/right for the next/previous period, hold a training and drag it to another day.
 */
export default function SchemaScreen() {
  const { weeks, sessionsByDate, moveSession, resetMove, goal, logs, logRun, removeLog } = usePlan();
  const [extra, setExtra] = useState<{ date: string; log?: RunLog } | null>(null); // a training outside the plan
  const today = todayIso();
  const [mode, setMode] = useRemembered<Mode>('kalender', 'week', (v) => MODES.some((m) => m.value === v));
  const [cursor, setCursor] = useState(today);
  const [sel, setSel] = useState<Placed | null>(null);
  const [moving, setMoving] = useState<Placed | null>(null); // tap-to-move mode
  const [drag, setDrag] = useState<{ item: Placed; x: number; y: number; over?: string } | null>(null);
  const [toast, setToast] = useState('');

  // Logged trainings show what was really run (km, minutes), not the plan.
  const runs = (d: string) => (sessionsByDate[d] ?? []).filter((x) => x.type !== 'rest').map((x) => asDone(x, logs[keyOf(x)]));
  const done = (x: Placed) => !!logs[keyOf(x)];
  const active = drag?.item ?? moving;

  // Where the active training may go: the same week, not in the past, not after the race.
  const allowed = useMemo(() => {
    if (!active) return new Map<string, 'ok' | 'tight'>();
    return new Map(weekDays(active.origDate).filter((d) => d >= today && d <= goal.raceDate && d !== active.date)
      .map((d) => {
        const clash = active.type !== 'strength' && (sessionsByDate[d] ?? []).some((x) => x.type !== 'rest' && x.type !== 'strength');
        return [d, !clash ? 'ok' as const : 'tight' as const];
      }));
  }, [active, today, goal.raceDate, sessionsByDate]);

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
              <TileGrid style={{ marginTop: 14 }}>
                <Tile tone="accent" style={s.small}>
                  <TileLabel tone="accent">Week {wkIdx + 1}</TileLabel>
                  <TileValue size="md" tone="accent" unit={`/ ${wk.targetKm} km`}>{Math.round(wkDone * 100) / 100}</TileValue>
                  <View style={{ marginTop: 8 }}><Bar value={wkDone} max={Math.max(1, wk.targetKm)} color={colors.onAccent} track="rgba(255,255,255,0.22)" /></View>
                </Tile>
                <Tile style={s.small}>
                  <TileLabel>Gedaan</TileLabel>
                  <TileValue size="md" unit={`/ ${wk.sessions.filter((x) => x.type !== 'rest').length}`}>{wk.sessions.filter((x) => x.type !== 'rest' && !!logs[keyOf(x)]).length}</TileValue>
                  <TileSub>trainingen</TileSub>
                </Tile>
              </TileGrid>
            )}

            {mode === 'maand' && (
              <View style={{ marginTop: 12 }}>
                <View style={s.gridRow}>{WD.map((w) => <Text key={w} style={s.wd}>{w}</Text>)}</View>
                {monthGrid(cursor).map((row) => (
                  <View key={row[0]} style={s.gridRow}>
                    {row.map((d) => {
                      const out = d.slice(0, 7) !== cursor.slice(0, 7);
                      const main = runs(d).find((x) => x.type !== 'strength') ?? runs(d)[0];
                      const isOver = drag?.over === d;
                      return (
                        <Pressable key={d} ref={dayRef(d)} onPress={() => tapDay(d)} {...(main ? dragProps(main) : {})} accessibilityRole="button" accessibilityLabel={prettyDate(d)}
                          style={[s.cell, noSelect, out && { opacity: 0.45 }, d === today && s.todayCell, dayTint(d), isOver && s.over]}>
                          <Text style={[s.num, d === goal.raceDate && { color: colors.danger }]}>{dayNum(d)}{d === goal.raceDate ? ' ⚑' : ''}</Text>
                          {runs(d).slice(0, 2).map((x) => <View key={x.type} style={[s.dot, { backgroundColor: TYPE_COLOR[x.type].bg }]}><Text style={[s.dotTxt, { color: TYPE_COLOR[x.type].fg }]} numberOfLines={1}>{done(x) ? '✓' : ''}{tinyLabel(x)}</Text></View>)}
                          {extrasOn(logs, d).slice(0, runs(d).length ? 1 : 2).map((l) => <View key={l.key} style={[s.dot, s.extraDot]}><Text style={[s.dotTxt, { color: colors.text }]} numberOfLines={1}>✓+{l.km ? Math.round(l.km) : 'Kr'}</Text></View>)}
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
                <More label="Legende" style={{ marginTop: 8 }}>
                  <View style={[s.row, { gap: 6, marginTop: 0 }]}>
                    {(['easy', 'long', 'tempo', 'interval', 'strength'] as const).map((t) => <View key={t} style={[s.dot, { backgroundColor: TYPE_COLOR[t].bg }]}><Text style={[s.dotTxt, { color: TYPE_COLOR[t].fg }]}>{{ easy: '8k rustig', long: 'L lang', tempo: 'T tempo', interval: 'I interval', strength: 'Kr kracht' }[t]}</Text></View>)}
                  </View>
                  <MoreText style={{ marginTop: 6 }}>✓ = gedaan.</MoreText>
                </More>
              </View>
            )}

            {mode === 'week' && weekDays(cursor).map((d) => {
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
                        style={({ pressed }) => [s.wCard, noSelect, pressed && { opacity: 0.8 }, drag && keyOf(drag.item) === keyOf(x) && { opacity: 0.35 }]}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <View style={[s.typeDot, { backgroundColor: TYPE_COLOR[x.type].bg }]} />
                          <Text style={[s.bold, { flex: 1 }]} numberOfLines={1}>{label(x)}</Text>
                          <Text style={s.amount}>{done(x) ? '✓ ' : ''}{amount(x)}</Text>
                        </View>
                        {x.manual && <Text style={s.muted} numberOfLines={1}>verplaatst</Text>}
                      </Pressable>
                    ))}
                    {extrasOn(logs, d).map((l) => <ExtraCard key={l.key} log={l} onPress={() => setExtra({ date: d, log: l })} />)}
                    {!runs(d).length && !extrasOn(logs, d).length && <Text style={[s.muted, { paddingVertical: 6 }]}>Rust</Text>}
                    {d <= today && !active && (
                      <Pressable onPress={() => setExtra({ date: d })} accessibilityRole="button" accessibilityLabel={`Extra training toevoegen op ${prettyDate(d)}`} hitSlop={6} style={{ alignSelf: 'flex-start', paddingVertical: 2 }}>
                        <Text style={s.link}>+ Training toevoegen</Text>
                      </Pressable>
                    )}
                  </View>
                  {moving && allowed.has(d) && <Pressable onPress={() => tapDay(d)} accessibilityRole="button" accessibilityLabel={`Verplaats naar ${prettyDate(d)}`} style={StyleSheet.absoluteFill} />}
                </View>
              );
            })}

            {mode === 'dag' && <DayView runs={runs(cursor)} onSelect={setSel} done={done} />}
            {mode === 'dag' && extrasOn(logs, cursor).map((l) => <View key={l.key} style={{ marginTop: 6 }}><ExtraCard log={l} onPress={() => setExtra({ date: cursor, log: l })} /></View>)}
            {mode === 'dag' && cursor <= today && <Pill label="+ Training toevoegen" onPress={() => setExtra({ date: cursor })} style={{ marginTop: 10 }} />}

            <Text style={[s.muted, { marginTop: 14, textAlign: 'center' }]}>Swipe voor {mode === 'maand' ? 'een andere maand' : mode === 'week' ? 'een andere week' : 'een andere dag'}{mode !== 'dag' ? ' · houd een training vast om te verslepen' : ''}</Text>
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

      {sel && !moving && !drag && (
        <View style={[s.sheet, shadow]}>
          <Text style={s.sheetTitle}>{label(sel)} · {prettyDate(sel.date)}</Text>
          <Text style={s.muted}>{amount(sel)}</Text>
          {sel.manual && <Text style={[s.muted, { marginTop: 6 }]}>Zelf verplaatst van {prettyDate(sel.origDate)}.</Text>}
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

/** A training you logged yourself, outside the plan. Tap to change or remove it. */
const ExtraCard = ({ log, onPress }: { log: RunLog; onPress: () => void }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Extra ${TYPE_LABEL[extraType(log)]} aanpassen`} style={({ pressed }) => [s.wCard, s.extraCard, pressed && { opacity: 0.8 }]}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={[s.typeDot, { backgroundColor: TYPE_COLOR[extraType(log)].bg }]} />
      <Text style={[s.bold, { flex: 1 }]} numberOfLines={1}>{extraType(log) === 'strength' ? 'Kracht' : TYPE_LABEL[extraType(log)]}</Text>
      <Text style={s.amount}>✓ {log.km ? `${log.km} km` : `${log.minutes} min`}</Text>
    </View>
    <Text style={s.muted}>extra, buiten je schema</Text>
  </Pressable>
);

/** One day: the trainings of that day as cards. */
function DayView({ runs, onSelect, done }: { runs: Placed[]; onSelect: (x: Placed) => void; done: (x: Placed) => boolean }) {
  return (
    <View style={{ marginTop: 12 }}>
      {runs.map((x) => (
        <Pressable key={x.type} onPress={() => onSelect(x)} accessibilityRole="button" style={[s.wCard, { marginTop: 6 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={[s.typeDot, { backgroundColor: TYPE_COLOR[x.type].bg }]} />
            <Text style={[s.bold, { flex: 1 }]}>{done(x) ? '✓ ' : ''}{label(x)}</Text>
            <Text style={s.amount}>{amount(x)}</Text>
          </View>
          {x.manual && <Text style={s.muted}>Zelf verplaatst van {prettyDate(x.origDate)}.</Text>}
        </Pressable>
      ))}
      {!runs.length && <Text style={[s.bold, { marginTop: 6 }]}>Rustdag</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  nav: { paddingHorizontal: 16, paddingVertical: 10 },
  link: { color: colors.accentInk, fontWeight: '600', fontSize: 14 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  bold: { color: colors.text, fontSize: 15, fontWeight: '600' },
  amount: { color: colors.muted, fontSize: 14, fontWeight: '500' },
  typeDot: { width: 10, height: 10, borderRadius: 5 },
  small: { minHeight: 0, paddingVertical: 14 },
  moveBar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, backgroundColor: colors.okSoft, borderRadius: 20, padding: 10, paddingLeft: 14 },
  gridRow: { flexDirection: 'row', gap: 4, marginBottom: 4 },
  wd: { flex: 1, textAlign: 'center', color: colors.muted, fontSize: 12, fontWeight: '500' },
  cell: { flex: 1, minHeight: 54, backgroundColor: colors.surface, borderRadius: 12, padding: 3, gap: 1, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  todayCell: { borderWidth: 1.5, borderColor: colors.accentInk },
  num: { fontSize: 11, fontWeight: '600', color: colors.text, marginLeft: 2 },
  dot: { borderRadius: nested(12, 3), paddingHorizontal: 2, paddingVertical: 0 },
  dotTxt: { fontSize: 10, lineHeight: 14, fontWeight: '700', textAlign: 'center' },
  allowOk: { backgroundColor: colors.okSoft, borderWidth: 1.5, borderColor: colors.ok },
  allowTight: { backgroundColor: colors.warnSoft, borderWidth: 1.5, borderColor: colors.warn },
  over: { borderWidth: 2, borderColor: colors.accent },
  dim: { opacity: 0.35 },
  weekRow: { flexDirection: 'row', gap: 10, paddingVertical: 4, borderRadius: 26, marginTop: 6, minHeight: 64 },
  todayRow: {},
  cap: { width: 50, borderRadius: 999, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
  capToday: { backgroundColor: colors.text, borderColor: 'transparent' },
  wdBig: { color: colors.muted, fontSize: 12, fontWeight: '500' },
  numBig: { color: colors.text, fontSize: 19, fontWeight: '600', marginTop: 1 },
  wCard: { backgroundColor: colors.surface, borderRadius: 22, paddingVertical: 16, paddingHorizontal: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  extraCard: { borderStyle: 'dashed', borderColor: colors.accentInk, borderWidth: 1 },
  extraDot: { backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  ghost: { position: 'absolute', width: 170, backgroundColor: colors.raised, borderRadius: 18, padding: 12, borderWidth: 2, opacity: 0.96 },
  toast: { position: 'absolute', left: 24, right: 24, bottom: TAB_SPACE - 10, backgroundColor: colors.text, borderRadius: 999, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center' },
  sheet: { position: 'absolute', left: 12, right: 12, bottom: TAB_SPACE - 14, backgroundColor: colors.raised, borderRadius: 30, padding: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  sheetTitle: { color: colors.text, fontSize: 18, fontWeight: '600', letterSpacing: -0.3 },
  act: { flex: 1, paddingVertical: 10 },
});
