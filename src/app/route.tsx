import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { geocode } from '@/routes/ors';
import { projectPoints, toGpx } from '@/routes/gpx';
import { planRoute } from '@/routes/planRoute';
import { shareGpx } from '@/routes/share';
import { DEFAULT_PREFS, LatLon, RoutePrefs, RouteResult } from '@/routes/types';
import { loadApiKey, saveApiKey } from '@/state/apiKey';
import { Card, Heading, Pill, Stat } from '@/ui/components';
import { colors } from '@/ui/theme';

const fetcher = (url: string, init: any) => fetch(url, init) as any;
const PREF_LABELS: [keyof RoutePrefs, string][] = [
  ['avoidHighways', 'Geen snelwegen of grote wegen'],
  ['avoidBusy', 'Drukte vermijden (rustige wegen)'],
  ['preferGreen', 'Liefst groen (park, bos)'],
  ['avoidFerries', 'Geen veerboten'],
];

export default function RouteScreen() {
  const { km, label } = useLocalSearchParams<{ km?: string; label?: string }>();
  const [distance, setDistance] = useState(Number(km) || 10);
  const [prefs, setPrefs] = useState<RoutePrefs>(DEFAULT_PREFS);
  const [mode, setMode] = useState<'loop' | 'p2p'>('loop');
  const [endText, setEndText] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [keyDraft, setKeyDraft] = useState('');
  const [start, setStart] = useState<LatLon | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<RouteResult | null>(null);
  const [seed, setSeed] = useState(1);

  useEffect(() => { loadApiKey().then(setApiKey); locate(); }, []);

  async function locate() {
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') { setError('Locatie geweigerd: geef toegang in je instellingen.'); return; }
      const p = await Location.getCurrentPositionAsync({});
      setStart({ lat: p.coords.latitude, lon: p.coords.longitude }); setError('');
    } catch { setError('Kon je locatie niet bepalen.'); }
  }

  async function generate(nextSeed = seed) {
    if (!start) { setError('Nog geen startpunt: tik op "Mijn locatie".'); return; }
    setBusy(true); setError('');
    try {
      const end = mode === 'p2p' && endText.trim() ? await geocode(fetcher, apiKey, endText.trim(), start) : undefined;
      setResult(await planRoute(fetcher, apiKey, { start, end, distanceKm: distance, prefs, seed: nextSeed }));
    } catch (e: any) { setError(e?.message ?? 'Route aanvragen mislukt'); }
    setBusy(false);
  }

  const pts = result ? projectPoints(result.points, 320, 220) : [];

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }} keyboardShouldPersistTaps="handled">
        <Pill label="‹ Terug" onPress={() => router.back()} style={{ alignSelf: 'flex-start', paddingVertical: 8 }} />
        <Heading size={44}>Route maken</Heading>
        {label ? <Text style={s.muted}>{label}</Text> : null}

        {!apiKey && (
          <Card style={{ marginTop: 16 }}>
            <Text style={s.bold}>Eenmalig: routesleutel</Text>
            <Text style={s.muted}>Maak gratis een account op openrouteservice.org, kopieer je API-sleutel en plak die hier. De sleutel blijft op dit toestel.</Text>
            <TextInput value={keyDraft} onChangeText={setKeyDraft} placeholder="API-sleutel" placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} style={s.input} />
            <Pill solid label="Bewaar sleutel" style={{ marginTop: 10 }} onPress={async () => { await saveApiKey(keyDraft); setApiKey(keyDraft.trim()); }} />
          </Card>
        )}

        <Text style={s.label}>Afstand</Text>
        <View style={s.row}>
          <Pill label="−1" onPress={() => setDistance((d) => Math.max(2, d - 1))} style={s.step} />
          <Text style={s.km}>{distance} km</Text>
          <Pill label="+1" onPress={() => setDistance((d) => Math.min(45, d + 1))} style={s.step} />
        </View>

        <Text style={s.label}>Type</Text>
        <View style={s.row}>
          <Pill label="Lus" active={mode === 'loop'} onPress={() => setMode('loop')} style={{ flex: 1 }} />
          <Pill label="Van A naar B" active={mode === 'p2p'} onPress={() => setMode('p2p')} style={{ flex: 1 }} />
        </View>
        {mode === 'p2p' && <TextInput value={endText} onChangeText={setEndText} placeholder="Eindpunt (adres of plaats)" placeholderTextColor={colors.muted} style={s.input} />}

        <Text style={s.label}>Startpunt</Text>
        <Text style={s.muted}>{start ? `${start.lat.toFixed(4)}, ${start.lon.toFixed(4)}` : 'Nog niet bepaald'}</Text>
        <Pill label="Mijn locatie gebruiken" onPress={locate} style={{ marginTop: 8 }} />

        <Text style={s.label}>Voorkeuren</Text>
        {PREF_LABELS.map(([k, t]) => (
          <View key={k} style={s.pref}>
            <Text style={{ flex: 1, color: colors.text, fontSize: 16 }}>{t}</Text>
            <Switch value={prefs[k]} onValueChange={(v) => setPrefs({ ...prefs, [k]: v })} trackColor={{ true: colors.accent, false: colors.cardAlt }} thumbColor={colors.bg} />
          </View>
        ))}

        <Pill solid label={busy ? 'Bezig…' : 'Maak route'} style={{ marginTop: 18 }} onPress={() => apiKey ? generate() : setError('Voeg eerst je API-sleutel toe.')} />
        {busy && <ActivityIndicator color={colors.accent} style={{ marginTop: 12 }} />}
        {error ? <Text style={s.error}>{error}</Text> : null}

        {result && (
          <Card style={{ marginTop: 20 }}>
            <Svg width="100%" height={220} viewBox="0 0 320 220">
              <Polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={colors.accent} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
              {pts[0] && <Circle cx={pts[0][0]} cy={pts[0][1]} r={7} fill={colors.text} />}
            </Svg>
            <View style={[s.row, { flexWrap: 'wrap' }]}>
              <Stat label="Afstand" value={`${result.distanceKm.toFixed(1)} km`} />
              <Stat label="Stijgen" value={result.ascentM != null ? `${Math.round(result.ascentM)} m` : '—'} />
            </View>
            {!result.onTarget && <Text style={s.muted}>Let op: dit is niet precies {distance} km. Probeer een andere variant.</Text>}
            <Pill label="Andere variant" style={{ marginTop: 12 }} onPress={() => { const n = seed + 1; setSeed(n); generate(n); }} />
            <Pill solid label="Exporteer GPX (voor je Garmin)" style={{ marginTop: 10 }} onPress={() => shareGpx(`Route ${result.distanceKm.toFixed(1)} km`, toGpx(`Route ${result.distanceKm.toFixed(1)} km`, result.points))} />
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 15, marginTop: 4 },
  bold: { color: colors.text, fontSize: 17, fontWeight: '700' },
  label: { color: colors.text, fontSize: 16, fontWeight: '700', marginTop: 22, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  step: { width: 64, paddingHorizontal: 0 },
  km: { flex: 1, textAlign: 'center', color: colors.text, fontSize: 40, fontFamily: 'BarlowCondensed_700Bold' },
  input: { backgroundColor: colors.card, borderRadius: 14, padding: 12, color: colors.text, fontSize: 15, marginTop: 10 },
  pref: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  error: { color: colors.danger, marginTop: 12, fontSize: 15 },
});
