import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { geocodeAny } from '@/routes/osrm';
import { cleanKey, keyProblem, testKey as runKeyTest } from '@/routes/ors';
import { toGpx } from '@/routes/gpx';
import { planRoute } from '@/routes/planRoute';
import { shareGpx } from '@/routes/share';
import { findTracks, Track, trackWorkout } from '@/routes/track';
import { DEFAULT_PREFS, LatLon, RoutePrefs, RouteResult } from '@/routes/types';
import { clearApiKey, loadApiKey, saveApiKey } from '@/state/apiKey';
import { Card, Heading, Pill, Stat } from '@/ui/components';
import RouteMap from '@/ui/RouteMap';
import { colors } from '@/ui/theme';

const BUILD = (process.env.EXPO_PUBLIC_BUILD ?? 'dev').slice(0, 7);
const fetcher = (url: string, init: any) => fetch(url, init) as any;
const PREF_LABELS: [keyof RoutePrefs, string][] = [
  ['avoidHighways', 'Geen snelwegen of grote wegen'],
  ['avoidBusy', 'Drukte vermijden (rustige wegen)'],
  ['preferGreen', 'Liefst groen (park, bos)'],
  ['avoidFerries', 'Geen veerboten'],
];

export default function RouteScreen() {
  const { km, label, type } = useLocalSearchParams<{ km?: string; label?: string; type?: string }>();
  const trackable = type === 'interval' || type === 'tempo';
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
  const [onTrack, setOnTrack] = useState(trackable);
  const [track, setTrack] = useState<Track | null>(null);
  const [trackMsg, setTrackMsg] = useState('');
  const [keyStatus, setKeyStatus] = useState('');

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
    setBusy(true); setError(''); setTrack(null); setTrackMsg('');
    try {
      if (onTrack && trackable) {
        const tracks = await findTracks(fetcher, start);
        if (!tracks.length) { setTrackMsg('Geen atletiekpiste gevonden binnen 15 km. Hieronder een gewone lus.'); }
        else {
          const t = tracks[0]; setTrack(t);
          setResult(t.distanceKm < 0.3 ? { points: [], distanceKm: 0, onTarget: true } : await planRoute(fetcher, apiKey, { start, end: t.pos, distanceKm: t.distanceKm, prefs, seed: nextSeed }));
          setBusy(false); return;
        }
      }
      const end = mode === 'p2p' && endText.trim() ? await geocodeAny(fetcher, apiKey, endText.trim(), start) : undefined;
      setResult(await planRoute(fetcher, apiKey, { start, end, distanceKm: distance, prefs, seed: nextSeed }));
    } catch (e: any) { setError(e?.message ?? 'Route aanvragen mislukt'); }
    setBusy(false);
  }

  const workout = onTrack && track && trackable ? trackWorkout(type as 'interval' | 'tempo', distance) : null;
  const mapMarkers = track ? [{ pos: track.pos, label: track.name }] : [];
  async function testKey() {
    setKeyStatus('Bezig met testen…');
    setKeyStatus(await runKeyTest(fetcher, apiKey));
  }

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }} keyboardShouldPersistTaps="handled">
        <Pill label="‹ Terug" onPress={() => router.back()} style={{ alignSelf: 'flex-start', paddingVertical: 8 }} />
        <Heading size={44}>Route maken</Heading>
        {label ? <Text style={s.muted}>{label}</Text> : null}

        <Card style={{ marginTop: 16 }}>
          {apiKey ? (
            <>
              <Text style={s.bold}>Routesleutel opgeslagen ✓</Text>
              <View style={s.row}>
                <Pill label="Test sleutel" onPress={testKey} style={{ flex: 1 }} />
                <Pill label="Verwijder" onPress={async () => { await clearApiKey(); setApiKey(''); setKeyStatus(''); }} style={{ flex: 1 }} />
              </View>
              {keyStatus ? <Text style={[s.muted, { fontSize: 13 }]} selectable>{keyStatus}</Text> : null}
            </>
          ) : (
            <>
              <Text style={s.bold}>Optioneel: gratis routesleutel (betere routes)</Text>
              <Text style={s.muted}>1. Ga naar openrouteservice.org en maak een gratis account{'\n'}2. Kies ‘Request a token’ (Free plan) en geef het een naam{'\n'}3. Kopieer de lange sleutel en plak die hieronder{'\n'}De sleutel blijft enkel op dit toestel.</Text>
              <Pill label="Open openrouteservice.org" style={{ marginTop: 10 }} onPress={() => Linking.openURL('https://account.heigit.org/signup')} />
              <TextInput value={keyDraft} onChangeText={setKeyDraft} placeholder="Plak hier je API-sleutel" placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} style={s.input} />
              {keyStatus ? <Text style={s.error} selectable>{keyStatus}</Text> : null}
              <Pill solid label="Bewaar sleutel" style={{ marginTop: 10 }} onPress={async () => { const p = keyProblem(keyDraft); if (p) { setKeyStatus(`✗ ${p}`); return; } await saveApiKey(keyDraft); setApiKey(cleanKey(keyDraft)); setKeyDraft(''); setKeyStatus(''); }} />
            </>
          )}
        </Card>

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

        {trackable && (
          <View style={[s.pref, { marginTop: 14 }]}>
            <Text style={{ flex: 1, color: colors.text, fontSize: 16, fontWeight: '700' }}>Op de piste (400 m)</Text>
            <Switch value={onTrack} onValueChange={setOnTrack} trackColor={{ true: colors.accent, false: colors.cardAlt }} thumbColor={colors.bg} />
          </View>
        )}

        <Text style={s.label}>Voorkeuren</Text>
        {PREF_LABELS.map(([k, t]) => (
          <View key={k} style={s.pref}>
            <Text style={{ flex: 1, color: colors.text, fontSize: 16 }}>{t}</Text>
            <Switch value={prefs[k]} onValueChange={(v) => setPrefs({ ...prefs, [k]: v })} trackColor={{ true: colors.accent, false: colors.cardAlt }} thumbColor={colors.bg} />
          </View>
        ))}

        <Pill solid label={busy ? 'Bezig…' : 'Maak route'} style={{ marginTop: 18 }} onPress={() => generate()} />
        {busy && <ActivityIndicator color={colors.accent} style={{ marginTop: 12 }} />}
        {error ? <Text style={s.error}>{error}</Text> : null}

        {result && (
          <Card style={{ marginTop: 20 }}>
            {trackMsg ? <Text style={s.muted}>{trackMsg}</Text> : null}
            {track && <Text style={s.bold}>{track.name} · {track.distanceKm.toFixed(1)} km van je start</Text>}
            {workout && (
              <View style={{ marginVertical: 10 }}>
                {workout.lines.map((l) => <Text key={l} style={s.ex}>• {l}</Text>)}
              </View>
            )}
            <RouteMap points={result.points} markers={mapMarkers} />
            <Text style={s.muted}>{result.source === 'ors' ? 'Routebron: openrouteservice (met voorkeuren)' : 'Basisroute (zonder voorkeuren voor rustig/groen). Voeg een werkende sleutel toe voor betere routes.'}</Text>
            <View style={[s.row, { flexWrap: 'wrap' }]}>
              <Stat label="Afstand" value={`${result.distanceKm.toFixed(1)} km`} />
              <Stat label="Stijgen" value={result.ascentM != null ? `${Math.round(result.ascentM)} m` : '—'} />
            </View>
            {!result.onTarget && !track && <Text style={s.muted}>Let op: dit is niet precies {distance} km. Probeer een andere variant.</Text>}
            <Pill label="Andere variant" style={{ marginTop: 12 }} onPress={() => { const n = seed + 1; setSeed(n); generate(n); }} />
            <Pill solid label="Exporteer GPX (voor je Garmin)" style={{ marginTop: 10 }} onPress={() => shareGpx(`Route ${result.distanceKm.toFixed(1)} km`, toGpx(`Route ${result.distanceKm.toFixed(1)} km`, result.points))} />
          </Card>
        )}
        <Text style={[s.muted, { fontSize: 12, marginTop: 24 }]}>Versie {BUILD}</Text>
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
  ex: { color: colors.text, fontSize: 16, paddingVertical: 3 },
  error: { color: colors.danger, marginTop: 12, fontSize: 15 },
});
