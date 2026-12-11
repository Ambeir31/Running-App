import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { IntegrationConfig, loadConfig, ownConfig, saveConfig } from '@/integrations/config';
import { useLinks } from '@/integrations/useLinks';
import { useStravaSync } from '@/integrations/useSync';
import { prettyDate } from '@/lib/dates';
import { usePlan } from '@/state/PlanContext';
import { Card, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';
import { Label, st } from './common';
import { IphonePaste } from './IphoneAgenda';

const since = (ms?: number) => (ms ? new Date(ms).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'nog niet');
const wizard = (wat: string) => router.push(`/koppelen?wat=${wat}&na=${encodeURIComponent('/settings/koppelingen')}`);

/** Status per connection. Not connected yet: one button that opens the step-by-step helper. */
export function LinksSection() {
  const { strava, agenda, update } = usePlan();
  const sync = useStravaSync(true);
  const links = useLinks();
  const [own, setOwn] = useState<Partial<IntegrationConfig>>({});
  const [adv, setAdv] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { ownConfig().then(setOwn); }, []);

  const google = async () => { setBusy(true); const r = await links.google(true); setBusy(false); setMsg(r.msg); };
  const saveOwn = async () => {
    await saveConfig({ ...own, stravaWorker: own.stravaWorker?.trim().replace(/\/$/, '') || undefined });
    await loadConfig(); setMsg('Bewaard op dit toestel.');
  };

  return (
    <View>
      <Text style={st.muted}>Koppel je apps één keer; daarna haalt de app zelf je loopjes en afspraken op. Alleen lezen: de app verandert niets in Strava of je agenda.</Text>
      <Pill solid label="Stap voor stap koppelen" style={{ marginTop: 14 }} onPress={() => router.push(`/koppelen?na=${encodeURIComponent('/settings/koppelingen')}`)} />

      <Label>Garmin via Strava</Label>
      <Card>
        <Text style={[st.line, { fontWeight: '800' }]}>{strava ? `✓ Gekoppeld${strava.name ? ` als ${strava.name}` : ''}` : 'Niet gekoppeld'}</Text>
        {strava ? <>
          <Text style={st.muted}>Laatst bijgewerkt: {since(strava.lastSync)}. De app kijkt zelf om de 3 uur.</Text>
          <Pill solid label={sync.busy ? 'Bezig…' : 'Nu bijwerken'} style={{ marginTop: 10 }} onPress={sync.busy ? undefined : sync.run} />
          <Pill label="Ontkoppel" style={{ marginTop: 8 }} onPress={() => { update({ strava: undefined }); setMsg('Strava losgekoppeld.'); }} />
        </> : <>
          <Text style={st.muted}>Je Garmin-loopjes komen vanzelf binnen: niveau bijgewerkt, trainingen afgevinkt.</Text>
          <Pill solid label="Koppel Garmin" style={{ marginTop: 10 }} onPress={() => wizard('strava')} />
        </>}
        {sync.msg ? <Text style={st.ok}>{sync.msg}</Text> : null}
      </Card>

      <Label>Agenda</Label>
      <Card>
        <Text style={[st.line, { fontWeight: '800' }]}>iPhone-agenda {agenda?.linked?.iphone ? `· ✓ ${prettyDate(agenda.linked.iphone)}` : ''}</Text>
        {agenda?.linked?.iphone ? <>
          <IphonePaste />
          <Pill label="Hoe werkt het ook alweer?" style={{ marginTop: 8 }} onPress={() => wizard('iphone')} />
          <Pill label="Ontkoppel" style={{ marginTop: 8 }} onPress={() => { links.unlink('iphone'); setMsg('iPhone-agenda losgekoppeld.'); }} />
        </> : <>
          <Text style={st.muted}>Alle agenda’s op je iPhone (iCloud, werk, Google…), via de app Opdrachten.</Text>
          <Pill solid label="Koppel iPhone-agenda" style={{ marginTop: 8 }} onPress={() => wizard('iphone')} />
        </>}

        <Text style={[st.line, { fontWeight: '800', marginTop: 16 }]}>Google Agenda {agenda?.linked?.google ? `· ✓ ${prettyDate(agenda.linked.google)}` : ''}</Text>
        {agenda?.linked?.google ? <>
          <Pill solid label={busy ? 'Bezig…' : 'Vernieuw'} style={{ marginTop: 8 }} onPress={busy ? undefined : google} />
          <Pill label="Ontkoppel" style={{ marginTop: 8 }} onPress={() => { links.unlink('google'); setMsg('Google Agenda losgekoppeld.'); }} />
        </> : <Pill solid label="Koppel Google Agenda" style={{ marginTop: 8 }} onPress={() => wizard('google')} />}

        <Text style={[st.line, { fontWeight: '800', marginTop: 16 }]}>Outlook {agenda?.linked?.outlook ? `· ✓ ${prettyDate(agenda.linked.outlook)}` : ''}</Text>
        {agenda?.linked?.outlook ? <>
          <Pill solid label="Vernieuw" style={{ marginTop: 8 }} onPress={() => links.outlook('/settings/koppelingen')} />
          <Pill label="Ontkoppel" style={{ marginTop: 8 }} onPress={() => { links.unlink('outlook'); setMsg('Outlook losgekoppeld.'); }} />
        </> : <Pill solid label="Koppel Outlook" style={{ marginTop: 8 }} onPress={() => wizard('outlook')} />}

        <Text style={[st.line, { fontWeight: '800', marginTop: 16 }]}>Een andere agenda</Text>
        <Pill label="Agenda-link of bestand" style={{ marginTop: 8 }} onPress={() => router.push('/settings/agenda')} />
        <Text style={st.muted}>Google geeft telkens een uur toegang: tik op Vernieuw als je agenda veranderde.</Text>
      </Card>
      {msg ? <Text style={st.ok}>{msg}</Text> : null}

      <Text onPress={() => setAdv(!adv)} accessibilityRole="button" style={{ color: colors.muted, fontWeight: '700', marginTop: 22, textDecorationLine: 'underline' }}>{adv ? 'Verberg gevorderde instellingen' : 'Gevorderd: sleutels zelf beheren'}</Text>
      {adv && <>
        <Label>Strava Client ID</Label>
        <TextInput value={own.stravaClientId ?? ''} onChangeText={(t) => setOwn({ ...own, stravaClientId: t.replace(/\D/g, '') })} keyboardType="number-pad" autoCapitalize="none" style={st.input} />
        <Label>Strava Client Secret</Label>
        <TextInput value={own.stravaSecret ?? ''} onChangeText={(t) => setOwn({ ...own, stravaSecret: t.trim() })} secureTextEntry autoCapitalize="none" style={st.input} />
        <Label>Of: adres Strava-tussenserver</Label>
        <TextInput value={own.stravaWorker ?? ''} onChangeText={(t) => setOwn({ ...own, stravaWorker: t })} placeholder="https://….workers.dev" placeholderTextColor={colors.muted} autoCapitalize="none" style={st.input} />
        <Label>Google Client ID</Label>
        <TextInput value={own.googleClientId ?? ''} onChangeText={(t) => setOwn({ ...own, googleClientId: t.trim() })} autoCapitalize="none" style={st.input} />
        <Label>Microsoft Application (client) ID</Label>
        <TextInput value={own.msClientId ?? ''} onChangeText={(t) => setOwn({ ...own, msClientId: t.trim() })} autoCapitalize="none" style={st.input} />
        <Pill label="Bewaar" style={{ marginTop: 10 }} onPress={saveOwn} />
        <Text style={st.muted}>Alles blijft op dit toestel en gaat niet mee in een profielexport.</Text>
      </>}
    </View>
  );
}
