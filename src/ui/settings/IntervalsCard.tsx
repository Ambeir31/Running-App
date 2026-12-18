import { useState } from 'react';
import { Linking, Text, TextInput, View } from 'react-native';
import { loadConfig } from '@/integrations/config';
import { cleanKey, intervalsBase, intervalsError, keyProblem, testIntervals } from '@/integrations/intervals';
import { useIntervalsSync } from '@/integrations/useSync';
import { todayIso } from '@/lib/dates';
import { usePlan } from '@/state/PlanContext';
import { Card, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';
import { st } from './common';
import { Step } from './GarminSetup';

const since = (ms?: number) => (ms ? new Date(ms).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'nog niet');

/** Garmin through intervals.icu (free): connect Garmin there once, paste the personal API key here. */
export function IntervalsCard() {
  const { intervals, update } = usePlan();
  const sync = useIntervalsSync(true);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const open = (url: string) => Linking.openURL(url);

  const link = async () => {
    const p = keyProblem(key);
    if (p) { setErr(p); return; }
    setBusy(true); setErr('');
    try {
      const k = cleanKey(key);
      const name = await testIntervals(intervalsBase((await loadConfig()).bridge), k);
      update({ intervals: { key: k, connectedAt: todayIso(), ...(name ? { name } : {}) } });
      setKey(''); setMsg('Gekoppeld. Je activiteiten van de laatste 4 maanden worden opgehaald…');
    } catch (e) { setErr(intervalsError(e)); } finally { setBusy(false); }
  };

  return (
    <Card>
      <Text style={[st.line, { fontWeight: '800' }]}>{intervals ? `✓ Gekoppeld${intervals.name ? ` als ${intervals.name}` : ''}` : 'Niet gekoppeld'}</Text>
      {intervals ? <>
        <Text style={st.muted}>Laatst opgehaald: {since(intervals.lastSync)}. De app kijkt zelf bij het openen, hoogstens om de 15 minuten: loopjes, andere sporten, rusthartslag, HRV en slaap.</Text>
        <Pill solid label={sync.busy ? 'Bezig…' : 'Nu ophalen'} style={{ marginTop: 10 }} onPress={sync.busy ? undefined : sync.run} />
        <Pill label="Ontkoppel" style={{ marginTop: 8 }} onPress={() => { update({ intervals: undefined }); setMsg('intervals.icu losgekoppeld. Je sleutel is van dit profiel gewist.'); }} />
      </> : <View>
        <Text style={st.muted}>Gratis. Garmin Connect stuurt alles naar intervals.icu, de app leest het daar. Je sleutel gaat enkel naar intervals.icu (via je eigen tussenserver) en wordt bij je profiel bewaard.</Text>

        <Step n={1} title="Garmin koppelen in intervals.icu">
          <Text style={st.muted}>Op intervals.icu: Settings › Garmin Connect › Connect. Zet “Download activities” en “Download wellness” aan. Koppel daar niet (alleen) Strava: activiteiten die uit Strava komen, geeft intervals.icu niet door aan andere apps.</Text>
          <Pill label="Open intervals.icu-instellingen" style={{ marginTop: 8 }} onPress={() => open('https://intervals.icu/settings')} />
        </Step>

        <Step n={2} title="API-sleutel aanmaken">
          <Text style={st.muted}>Onderaan dezelfde pagina: Developer Settings › API key › Generate (of View). Kopieer de sleutel.</Text>
        </Step>

        <Step n={3} title="Plak hem hier en koppel">
          <TextInput value={key} onChangeText={setKey} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="API-sleutel van intervals.icu" placeholderTextColor={colors.muted} style={[st.input, { marginTop: 8 }]} onSubmitEditing={link} />
          <Pill solid label={busy ? 'Even kijken…' : 'Koppel intervals.icu'} style={{ marginTop: 10 }} onPress={busy ? undefined : link} />
          <Text style={st.muted}>Plak je sleutel enkel hier in de app, nooit in een chat.</Text>
        </Step>
      </View>}
      {err ? <Text style={[st.ok, { color: colors.danger }]}>{err}</Text> : null}
      {sync.msg || msg ? <Text style={st.ok}>{sync.msg || msg}</Text> : null}
    </Card>
  );
}
