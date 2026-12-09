import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { toGpx } from '@/routes/gpx';
import { geocodeAny } from '@/routes/osrm';
import { planVariants } from '@/routes/planRoute';
import { shareGpx } from '@/routes/share';
import { findTracks, Track, trackWorkout } from '@/routes/track';
import { DEFAULT_PREFS, LatLon, RoutePrefs, RouteResult } from '@/routes/types';
import RouteMap from '@/ui/RouteMap';
import { colors, fonts } from '@/ui/theme';

const BUILD = (process.env.EXPO_PUBLIC_BUILD ?? 'dev').slice(0, 7);
const fetcher = (url: string, init: any) => fetch(url, init) as any;
const ROUTE_COLORS = ['#0F3D2E', '#D2691E', '#2A6FDB'];
const NAMES = ['A', 'B', 'C'];
const PREF_LABELS: [keyof RoutePrefs, string][] = [
  ['avoidHighways', 'Geen drukke grote wegen'],
  ['avoidBusy', 'Rustige straten'],
  ['preferGreen', 'Liefst groen'],
];

type Option = RouteResult & { id: string; color: string; name: string };

export default function RouteScreen() {
  const { km, label, type } = useLocalSearchParams<{ km?: string; label?: string; type?: string }>();
  const insets = useSafeAreaInsets();
  const trackable = type === 'interval' || type === 'tempo';
  const [distance, setDistance] = useState(Number(km) || 10);
  const [prefs, setPrefs] = useState<RoutePrefs>(DEFAULT_PREFS);
  const [mode, setMode] = useState<'loop' | 'p2p'>('loop');
  const [endText, setEndText] = useState('');
  const [endCommitted, setEndCommitted] = useState('');
  const [start, setStart] = useState<LatLon | null>(null);
  const [options, setOptions] = useState<Option[]>([]);
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [batch, setBatch] = useState(0);
  const [onTrack, setOnTrack] = useState(trackable);
  const [track, setTrack] = useState<Track | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sheetH, setSheetH] = useState(300);
  const [retry, setRetry] = useState(0);

  useEffect(() => { locate(); }, []);

  async function locate() {
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') { setError('Geen toegang tot je locatie. Sta locatie toe in je instellingen.'); return; }
      const p = await Location.getCurrentPositionAsync({});
      setStart({ lat: p.coords.latitude, lon: p.coords.longitude }); setError('');
    } catch { setError('Kon je locatie niet bepalen.'); }
  }

  async function generate(nextBatch: number) {
    if (!start) return;
    if (mode === 'p2p' && !endCommitted) return;
    setBusy(true); setError('');
    try {
      let end: LatLon | undefined, dist = distance, foundTrack: Track | null = null;
      if (onTrack && trackable) {
        const tracks = await findTracks(fetcher, start).catch(() => []);
        foundTrack = tracks[0] ?? null;
        if (foundTrack && foundTrack.distanceKm >= 0.3) { end = foundTrack.pos; dist = foundTrack.distanceKm; }
      } else if (mode === 'p2p') { end = await geocodeAny(fetcher, '', endCommitted, start); }
      setTrack(foundTrack);
      const res = await planVariants(fetcher, '', { start, end, distanceKm: dist, prefs }, 3, nextBatch);
      const opts = res.map((r, i) => ({ ...r, id: `${nextBatch}-${i}`, color: ROUTE_COLORS[i % 3], name: NAMES[i % 3] }));
      setOptions(opts); setSelected(opts[0].id);
    } catch (e: any) { setOptions([]); setError(e?.message ?? 'Routes zoeken mislukt'); }
    setBusy(false);
  }

  // build routes automatically when something changes
  useEffect(() => {
    if (!start) return;
    const t = setTimeout(() => { setBatch(0); generate(0); }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, distance, prefs, mode, endCommitted, onTrack, retry]);

  const chosen = options.find((o) => o.id === selected);
  const workout = onTrack && track && trackable ? trackWorkout(type as 'interval' | 'tempo', distance) : null;
  const minutes = (km2: number) => Math.round(km2 * (trackable ? 5.5 : 6.2));
  const mapRoutes = useMemo(() => options.map((o) => ({ id: o.id, points: o.points, color: o.color })), [options]);
  const markers = useMemo(() => (track ? [{ pos: track.pos, label: track.name }] : []), [track]);

  return (
    <View style={s.root}>
      <RouteMap routes={mapRoutes} selectedId={selected} onSelect={setSelected} markers={markers} start={start} topInset={insets.top} bottomInset={sheetH} />

      <View style={[s.top, { top: insets.top + 10 }]} pointerEvents="box-none">
        <Pressable style={s.round} onPress={() => router.back()} accessibilityLabel="Terug"><Text style={s.roundText}>‹</Text></Pressable>
        {label ? <View style={s.titlePill}><Text style={s.titleText}>{label}</Text></View> : null}
      </View>

      <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]} onLayout={(e) => setSheetH(e.nativeEvent.layout.height)}>
        <View style={s.handle} />
        <View style={s.distRow}>
          <Pressable style={s.step} onPress={() => setDistance((d) => Math.max(2, d - 1))}><Text style={s.stepText}>−</Text></Pressable>
          <Text style={s.km}>{distance} km</Text>
          <Pressable style={s.step} onPress={() => setDistance((d) => Math.min(45, d + 1))}><Text style={s.stepText}>+</Text></Pressable>
        </View>

        {error ? (
          <View style={s.errorBox}>
            <Text style={s.errorText}>{error}</Text>
            <Pressable style={s.smallBtn} onPress={() => { if (!start) locate(); else setRetry((n) => n + 1); }}><Text style={s.smallBtnText}>Opnieuw proberen</Text></Pressable>
          </View>
        ) : mode === 'p2p' && !endCommitted && !(onTrack && trackable) ? (
          <Text style={s.hint}>Vul je eindpunt in bij Instellingen.</Text>
        ) : (
          <View style={s.cards}>
            {(options.length ? options : [null, null, null]).map((o, i) => (
              <Pressable key={o?.id ?? i} disabled={!o} onPress={() => o && setSelected(o.id)} style={[s.card, o && o.id === selected && { borderColor: o.color, backgroundColor: '#fff' }]}>
                <View style={[s.bar, { backgroundColor: o?.color ?? ROUTE_COLORS[i] }]} />
                {o ? (
                  <>
                    <Text style={s.cardName}>Route {o.name}</Text>
                    <Text style={s.cardKm}>{o.distanceKm.toFixed(1)} km</Text>
                    <Text style={s.cardMin}>± {minutes(o.distanceKm)} min</Text>
                  </>
                ) : busy ? <ActivityIndicator color={colors.accent} style={{ marginTop: 18 }} /> : <Text style={s.cardMin}>—</Text>}
              </Pressable>
            ))}
          </View>
        )}
        {busy && options.length > 0 ? <Text style={s.hint}>Nieuwe routes zoeken…</Text> : null}
        {track ? <Text style={s.hint}>Piste: {track.name} · {track.distanceKm.toFixed(1)} km van je start</Text> : null}
        {workout ? <Text style={s.workout}>{workout.lines.join('  ·  ')}</Text> : null}

        <View style={s.actions}>
          <Pressable style={[s.btn, s.btnOutline]} disabled={busy || !start} onPress={() => { const n = batch + 1; setBatch(n); generate(n); }}>
            <Text style={s.btnOutlineText}>Andere routes</Text>
          </Pressable>
          <Pressable style={[s.btn, s.btnSolid, !chosen && { opacity: 0.4 }]} disabled={!chosen} onPress={() => chosen && shareGpx(`Route ${chosen.distanceKm.toFixed(1)} km`, toGpx(`Route ${chosen.distanceKm.toFixed(1)} km`, chosen.points))}>
            <Text style={s.btnSolidText}>Naar mijn Garmin</Text>
          </Pressable>
        </View>

        <Pressable onPress={() => setSettingsOpen((o) => !o)} style={s.settingsToggle}>
          <Text style={s.settingsToggleText}>Instellingen {settingsOpen ? '▴' : '▾'}</Text>
        </Pressable>
        {settingsOpen && (
          <ScrollView style={{ maxHeight: 260 }} keyboardShouldPersistTaps="handled">
            <View style={s.segment}>
              <Pressable style={[s.seg, mode === 'loop' && s.segOn]} onPress={() => setMode('loop')}><Text style={[s.segText, mode === 'loop' && s.segTextOn]}>Rondje</Text></Pressable>
              <Pressable style={[s.seg, mode === 'p2p' && s.segOn]} onPress={() => setMode('p2p')}><Text style={[s.segText, mode === 'p2p' && s.segTextOn]}>Van A naar B</Text></Pressable>
            </View>
            {mode === 'p2p' && (
              <View style={s.endRow}>
                <TextInput value={endText} onChangeText={setEndText} onSubmitEditing={() => setEndCommitted(endText.trim())} placeholder="Eindpunt (adres of plaats)" placeholderTextColor={colors.muted} style={s.input} returnKeyType="search" />
                <Pressable style={s.smallBtn} onPress={() => setEndCommitted(endText.trim())}><Text style={s.smallBtnText}>Zoek</Text></Pressable>
              </View>
            )}
            <Pressable style={s.linkRow} onPress={locate}><Text style={s.link}>📍 Start vanaf mijn huidige locatie</Text></Pressable>
            {trackable && (
              <View style={s.prefRow}>
                <Text style={s.prefText}>Op de piste (400 m)</Text>
                <Switch value={onTrack} onValueChange={setOnTrack} trackColor={{ true: colors.accent, false: colors.cardAlt }} thumbColor={colors.bg} />
              </View>
            )}
            {PREF_LABELS.map(([k, t]) => (
              <View key={k} style={s.prefRow}>
                <Text style={s.prefText}>{t}</Text>
                <Switch value={prefs[k]} onValueChange={(v) => setPrefs({ ...prefs, [k]: v })} trackColor={{ true: colors.accent, false: colors.cardAlt }} thumbColor={colors.bg} />
              </View>
            ))}
            <Text style={s.version}>Versie {BUILD}{Platform.OS === 'web' ? ' · kaart © OpenStreetMap' : ''}</Text>
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.cardAlt, overflow: 'hidden' },
  top: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.96)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#DDE5E0' },
  roundText: { fontSize: 30, lineHeight: 34, color: colors.text, marginTop: -3 },
  titlePill: { backgroundColor: 'rgba(255,255,255,0.96)', borderRadius: 20, paddingVertical: 8, paddingHorizontal: 14, borderWidth: 1, borderColor: '#DDE5E0' },
  titleText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingTop: 8, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 12, elevation: 12 },
  handle: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: '#CDBFA8', marginBottom: 8 },
  distRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  step: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 24, color: colors.text, marginTop: -2 },
  km: { fontFamily: fonts.heading, fontSize: 38, color: colors.text },
  cards: { flexDirection: 'row', gap: 8, marginTop: 8 },
  card: { flex: 1, minHeight: 92, backgroundColor: colors.card, borderRadius: 16, padding: 10, borderWidth: 2, borderColor: 'transparent' },
  bar: { height: 5, borderRadius: 3, marginBottom: 6 },
  cardName: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  cardKm: { color: colors.text, fontSize: 20, fontFamily: fonts.heading },
  cardMin: { color: colors.muted, fontSize: 12 },
  hint: { color: colors.muted, fontSize: 13, marginTop: 8 },
  workout: { color: colors.text, fontSize: 12, marginTop: 4 },
  errorBox: { backgroundColor: colors.card, borderRadius: 14, padding: 12, marginTop: 8, gap: 8 },
  errorText: { color: colors.danger, fontSize: 14 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  btn: { flex: 1, paddingVertical: 14, borderRadius: 26, alignItems: 'center' },
  btnOutline: { borderWidth: 1.5, borderColor: colors.text },
  btnOutlineText: { color: colors.text, fontWeight: '600', fontSize: 15 },
  btnSolid: { backgroundColor: colors.accent },
  btnSolidText: { color: colors.onAccent, fontWeight: '700', fontSize: 15 },
  settingsToggle: { alignItems: 'center', paddingVertical: 10 },
  settingsToggleText: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  segment: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: 20, padding: 3 },
  seg: { flex: 1, paddingVertical: 9, borderRadius: 17, alignItems: 'center' },
  segOn: { backgroundColor: colors.accent },
  segText: { color: colors.text, fontWeight: '600' },
  segTextOn: { color: colors.onAccent },
  endRow: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 8 },
  input: { flex: 1, backgroundColor: colors.card, borderRadius: 14, padding: 12, color: colors.text, fontSize: 15 },
  smallBtn: { alignSelf: 'flex-start', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 20, backgroundColor: colors.accent },
  smallBtnText: { color: colors.onAccent, fontWeight: '600', fontSize: 14 },
  linkRow: { paddingVertical: 12 },
  link: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  prefRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  prefText: { flex: 1, color: colors.text, fontSize: 15 },
  version: { color: colors.muted, fontSize: 11, marginTop: 10, marginBottom: 6 },
});
