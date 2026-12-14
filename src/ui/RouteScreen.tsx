import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { toGpx } from '@/routes/gpx';
import { geocodeAny, geocodeNominatim, reverseNominatim } from '@/routes/osrm';
import { planVariants } from '@/routes/planRoute';
import { shareGpx } from '@/routes/share';
import { findTracks, Track, trackWorkout } from '@/routes/track';
import { DEFAULT_PREFS, LatLon, RoutePrefs, RouteResult } from '@/routes/types';
import { TabIcon } from './icons';
import RouteMap from './RouteMap';
import { colors, nested } from './theme';
import { useTheme } from './ThemeContext';
import { useRemembered } from '@/lib/useRemembered';

const BUILD = (process.env.EXPO_PUBLIC_BUILD ?? 'dev').slice(0, 7);
const fetcher = (url: string, init: any) => fetch(url, init) as any;
const NAMES = ['A', 'B', 'C'];
const web = Platform.OS === 'web';
const PREF_LABELS: [keyof RoutePrefs, string][] = [
  ['avoidHighways', 'Geen drukke grote wegen'],
  ['avoidBusy', 'Rustige straten'],
  ['preferGreen', 'Liefst groen'],
];

type Option = RouteResult & { id: string; name: string };

/**
 * Full-screen map with three route suggestions. Opened from a training (with its distance and type)
 * or as the Kaart tab (`tab`), where you choose the distance and options yourself.
 */
export function RouteScreen({ tab = false }: { tab?: boolean }) {
  const { km, label, type } = useLocalSearchParams<{ km?: string; label?: string; type?: string }>();
  const insets = useSafeAreaInsets();
  const { neon } = useTheme(); // one colour for every route: the chosen one lights up, the others are faded
  const [kmText, setKmText] = useState<string | null>(null);
  const trackable = type === 'interval' || type === 'tempo';
  // Remembered on this device: the Kaart tab's distance, loop or A→B, preferences, open settings.
  const [kmMem, setKmMem] = useRemembered('kaart-km', 10, (v) => typeof v === 'number' && v >= 1 && v <= 60);
  const [kmLocal, setKmLocal] = useState(Number(km) || 10);
  const distance = tab ? kmMem : kmLocal;
  const setDistance = tab ? setKmMem : setKmLocal;
  const [prefs, setPrefs] = useRemembered<RoutePrefs>('route-voorkeuren', DEFAULT_PREFS, (v) => !!v && typeof v === 'object');
  const [mode, setMode] = useRemembered<'loop' | 'p2p'>('route-soort', 'loop', (v) => v === 'loop' || v === 'p2p');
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
  const [settingsOpen, setSettingsOpen] = useRemembered('kaart-instellingen-open', false, (v) => typeof v === 'boolean');
  const [sheetH, setSheetH] = useState(300);
  const [retry, setRetry] = useState(0);
  // Where the loop starts: your location, a pin on the map, or an address.
  const [startInfo, setStartInfo] = useState<{ p: LatLon; label: string } | null>(null);
  const [startOpen, setStartOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [addr, setAddr] = useState('');
  const [addrBusy, setAddrBusy] = useState(false);
  const [addrErr, setAddrErr] = useState('');

  useEffect(() => { locate(); }, []);

  async function locate() {
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') { setError('Geen toegang tot je locatie. Sta locatie toe in je instellingen.'); return; }
      const p = await Location.getCurrentPositionAsync({});
      const here = { lat: p.coords.latitude, lon: p.coords.longitude };
      setStart(here); setStartInfo({ p: here, label: 'Mijn locatie' }); setError('');
    } catch { setError('Kon je locatie niet bepalen.'); setStartOpen(true); }
  }

  /** A start chosen on the map (tap or dragged pin): its street name is looked up afterwards. */
  function pickStart(p: LatLon) {
    setPicking(false); setStart(p); setError(''); setStartInfo({ p, label: 'Gekozen punt op de kaart' });
    reverseNominatim(fetcher, p).then((name) => name && setStartInfo((cur) => (cur?.p === p ? { p, label: name } : cur)));
  }

  async function findAddress() {
    const q = addr.trim(); if (!q) return;
    setAddrBusy(true); setAddrErr('');
    try {
      const p = await geocodeNominatim(fetcher, q, start ?? undefined);
      setStart(p); setStartInfo({ p, label: q }); setError(''); setStartOpen(false);
    } catch (e: any) { setAddrErr(e?.message ?? 'Adres niet gevonden'); }
    setAddrBusy(false);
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
      const opts = res.map((r, i) => ({ ...r, id: `${nextBatch}-${i}`, name: NAMES[i % 3] }));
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
  const commitKm = () => { const v = Math.round(Number((kmText ?? '').replace(',', '.'))); if (v >= 1 && v <= 60) setDistance(v); setKmText(null); };
  const sheetBottom = tab ? Math.max(insets.bottom, 10) + 6 + 64 + 10 : 8;
  const workout = onTrack && track && trackable ? trackWorkout(type as 'interval' | 'tempo', distance) : null;
  const minutes = (km2: number) => Math.round(km2 * (trackable ? 5.5 : 6.2));
  const mapRoutes = useMemo(() => options.map((o) => ({ id: o.id, points: o.points, color: neon })), [options, neon]);
  const markers = useMemo(() => (track ? [{ pos: track.pos, label: track.name }] : []), [track]);

  return (
    <View style={s.root}>
      <RouteMap routes={mapRoutes} selectedId={selected} onSelect={setSelected} markers={markers} start={start} accentColor={neon} onPickStart={pickStart} picking={picking} topInset={tab ? insets.top + 62 : insets.top} bottomInset={sheetH + sheetBottom} />

      <View style={[s.top, { top: insets.top + 10 }]} pointerEvents="box-none">
        {!tab && <Pressable style={s.round} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityLabel="Terug"><TabIcon name="back" color={colors.text} size={18} /></Pressable>}
        {tab ? <View style={s.titlePill}><Text style={s.titleText}>Kaart</Text></View> : label ? <View style={s.titlePill}><Text style={s.titleText}>{label}</Text></View> : null}
      </View>

      {picking && (
        <View style={[s.titlePill, s.pickPill, { bottom: sheetBottom + sheetH + 10 }]}>
          <TabIcon name="flag" color={colors.text} size={16} weight="600" />
          <Text style={[s.titleText, { flex: 1 }]}>Tik op de kaart waar je wil starten</Text>
          <Pressable onPress={() => setPicking(false)} accessibilityRole="button" hitSlop={8}><Text style={s.link}>Annuleer</Text></Pressable>
        </View>
      )}

      <View style={[s.sheet, { bottom: sheetBottom, paddingBottom: tab ? 12 : Math.max(insets.bottom, 12) }]} onLayout={(e) => setSheetH(e.nativeEvent.layout.height)}>
        <View style={s.handle} />
        <View style={s.distRow}>
          <Pressable style={s.step} accessibilityLabel="Kilometer minder" onPress={() => setDistance((d) => Math.max(1, d - 1))}><Text style={s.stepText}>−</Text></Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
            <TextInput value={kmText ?? String(distance)} onFocus={() => setKmText(String(distance))} onChangeText={setKmText} onBlur={commitKm} onSubmitEditing={commitKm}
              keyboardType="numeric" inputMode="numeric" returnKeyType="done" selectTextOnFocus accessibilityLabel="Afstand in kilometer" style={[s.km, s.kmInput]} maxLength={2} />
            <Text style={s.kmUnit}> km</Text>
          </View>
          <Pressable style={s.step} accessibilityLabel="Kilometer meer" onPress={() => setDistance((d) => Math.min(60, d + 1))}><Text style={s.stepText}>+</Text></Pressable>
        </View>

        <Pressable onPress={() => setStartOpen((o) => !o)} accessibilityRole="button" accessibilityLabel="Startpunt wijzigen" style={s.startRow}>
          <TabIcon name="flag" color={colors.text} size={16} weight="600" />
          <Text style={s.startText} numberOfLines={1}>Start: {start ? (startInfo?.p === start ? startInfo.label : 'gekozen punt') : 'nog niet gekozen'}</Text>
          <Text style={s.startEdit}>{startOpen ? 'Sluit' : 'Wijzig'}</Text>
        </Pressable>
        {startOpen && (
          <View style={{ marginTop: 6 }}>
            <View style={s.endRow}>
              <TextInput value={addr} onChangeText={setAddr} onSubmitEditing={findAddress} placeholder="Adres of plaats, bv. Kouter, Gent" placeholderTextColor={colors.muted}
                style={s.input} returnKeyType="search" autoCorrect={false} accessibilityLabel="Startadres" />
              <Pressable style={[s.smallBtn, { alignSelf: 'auto' }]} onPress={findAddress} disabled={addrBusy}>
                {addrBusy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={s.smallBtnText}>Zoek</Text>}
              </Pressable>
            </View>
            {addrErr ? <Text style={s.errorText}>{addrErr}</Text> : null}
            <View style={s.startBtns}>
              {web && <Pressable style={s.chip} onPress={() => { setPicking(true); setStartOpen(false); }} accessibilityRole="button"><Text style={s.chipText}>📍 Pin op de kaart</Text></Pressable>}
              <Pressable style={s.chip} onPress={() => { locate(); setStartOpen(false); }} accessibilityRole="button"><Text style={s.chipText}>Mijn locatie</Text></Pressable>
            </View>
            {web && <Text style={s.hint}>Je kan de startpin ook verslepen. De ronde begint en eindigt daar.</Text>}
          </View>
        )}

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
              <Pressable key={o?.id ?? i} disabled={!o} onPress={() => o && setSelected(o.id)} style={[s.card, o && o.id === selected && { borderColor: neon, backgroundColor: colors.surface }]}>
                <View style={[s.bar, { backgroundColor: neon, opacity: o && o.id === selected ? 1 : 0.35 }]} />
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
          <Text style={s.settingsToggleText}>{tab ? 'Rondje of A→B, voorkeuren' : 'Instellingen'} {settingsOpen ? '▴' : '▾'}</Text>
        </Pressable>
        {settingsOpen && (
          <ScrollView style={{ maxHeight: tab ? 190 : 260 }} keyboardShouldPersistTaps="handled">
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
  round: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.glass, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...({ backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' } as object) },
  roundText: { fontSize: 30, lineHeight: 34, color: colors.text, marginTop: -3 },
  titlePill: { backgroundColor: colors.glass, borderRadius: 999, paddingVertical: 11, paddingHorizontal: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...({ backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' } as object) },
  titleText: { color: colors.text, fontWeight: '600', fontSize: 14 },
  sheet: { position: 'absolute', left: 8, right: 8, bottom: 8, backgroundColor: colors.raised, borderRadius: 30, paddingHorizontal: 16, paddingTop: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 24, elevation: 12 },
  handle: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: colors.line, marginBottom: 8 },
  distRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  step: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 24, color: colors.text, marginTop: -2 },
  km: { fontSize: 38, fontWeight: '300', letterSpacing: -1.2, color: colors.text },
  kmInput: { minWidth: 30, maxWidth: 70, textAlign: 'right', padding: 0, borderBottomWidth: 1, borderBottomColor: colors.line, ...({ outlineStyle: 'none' } as object) },
  kmUnit: { fontSize: 20, color: colors.muted, fontWeight: '500' },
  cards: { flexDirection: 'row', gap: 8, marginTop: 8 },
  card: { flex: 1, minHeight: 84, backgroundColor: colors.card, borderRadius: nested(30, 16), padding: 12, borderWidth: 1.5, borderColor: 'transparent' },
  bar: { height: 5, borderRadius: 3, marginBottom: 6 },
  cardName: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  cardKm: { color: colors.text, fontSize: 21, fontWeight: '300', letterSpacing: -0.5 },
  cardMin: { color: colors.muted, fontSize: 12 },
  hint: { color: colors.muted, fontSize: 13, marginTop: 8 },
  workout: { color: colors.text, fontSize: 12, marginTop: 4 },
  errorBox: { backgroundColor: colors.card, borderRadius: 14, padding: 12, marginTop: 8, gap: 8 },
  errorText: { color: colors.danger, fontSize: 14 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  btn: { flex: 1, paddingVertical: 14, borderRadius: 26, alignItems: 'center' },
  btnOutline: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
  btnOutlineText: { color: colors.text, fontWeight: '600', fontSize: 15 },
  btnSolid: { backgroundColor: colors.accent },
  btnSolidText: { color: colors.onAccent, fontWeight: '700', fontSize: 15 },
  settingsToggle: { alignItems: 'center', paddingVertical: 10 },
  settingsToggleText: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  segment: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: 20, padding: 3 },
  seg: { flex: 1, paddingVertical: 9, borderRadius: nested(20, 3), alignItems: 'center' },
  segOn: { backgroundColor: colors.text },
  segText: { color: colors.text, fontWeight: '600' },
  segTextOn: { color: colors.bg },
  endRow: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 8 },
  input: { flex: 1, backgroundColor: colors.card, borderRadius: 14, padding: 12, color: colors.text, fontSize: 15 },
  smallBtn: { alignSelf: 'flex-start', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 20, backgroundColor: colors.accent },
  smallBtnText: { color: colors.onAccent, fontWeight: '600', fontSize: 14 },
  startRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: colors.card, borderRadius: nested(30, 16) },
  startText: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '600' },
  startEdit: { color: colors.accentInk, fontSize: 14, fontWeight: '600' },
  startBtns: { flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' },
  chip: { paddingVertical: 9, paddingHorizontal: 14, borderRadius: 999, backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  chipText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  pickPill: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  link: { color: colors.accentInk, fontSize: 15, fontWeight: '600' },
  prefRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  prefText: { flex: 1, color: colors.text, fontSize: 15 },
  version: { color: colors.muted, fontSize: 11, marginTop: 10, marginBottom: 6 },
});
