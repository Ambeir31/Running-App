import { useEffect, useState } from 'react';
import { Linking, Platform, Text, TextInput, View } from 'react-native';
import { mergeSource } from '@/domain/agenda';
import { callbackUrl, IntegrationConfig, loadConfig, ownConfig, randomId, saveConfig } from '@/integrations/config';
import { fetchGoogleEvents, googleToken } from '@/integrations/google';
import { outlookLoginUrl } from '@/integrations/outlook';
import { loginUrl, STRAVA_STATE } from '@/integrations/strava';
import { useStravaSync } from '@/integrations/useSync';
import { addDays } from '@/lib/calendar';
import { prettyDate, todayIso } from '@/lib/dates';
import { usePlan } from '@/state/PlanContext';
import { Card, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';
import { Label, st } from './common';

const web = Platform.OS === 'web';
const go = (url: string) => { if (web) window.location.assign(url); else Linking.openURL(url); };
const since = (ms?: number) => (ms ? new Date(ms).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'nog niet');

/** Direct connections: Strava (runs from Garmin), Google Calendar, Outlook. */
export function LinksSection() {
  const { strava, agenda, update, goal } = usePlan();
  const sync = useStravaSync(true);
  const [cfg, setCfg] = useState<IntegrationConfig | null>(null);
  const [own, setOwn] = useState<Partial<IntegrationConfig>>({});
  const [setup, setSetup] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');
  const today = todayIso();
  const to = goal.raceDate > addDays(today, 120) ? goal.raceDate : addDays(today, 120);

  useEffect(() => { loadConfig().then(setCfg); ownConfig().then(setOwn); }, []);

  const connectStrava = () => {
    if (!cfg?.stravaWorker) return setMsg('Eerst de Strava-tussenserver instellen (zie onderaan).');
    const state = randomId(24);
    localStorage.setItem(STRAVA_STATE, state);
    go(loginUrl(cfg.stravaWorker, state));
  };
  const google = async (again: boolean) => {
    if (!cfg?.googleClientId) return setMsg('Eerst de Google-koppeling instellen (zie onderaan).');
    setBusy('google'); setMsg('');
    try {
      const token = await googleToken(cfg.googleClientId, again);
      const r = await fetchGoogleEvents(token, addDays(today, -7), to);
      update({ agenda: mergeSource(agenda, 'google', r.events, today) });
      setMsg(`Google Agenda: ${r.events.length} afspraken uit ${r.calendars} ${r.calendars === 1 ? 'agenda' : 'agenda’s'}.`);
    } catch (e) {
      const m = e instanceof Error ? e.message : '';
      setMsg(m === 'closed' ? 'Het Google-venster werd gesloten.' : m === 'access_denied' || m === 'denied' ? 'Je gaf geen toegang tot je agenda.' : m === 'gis' ? 'Kon Google niet laden. Controleer je verbinding of contentblocker.' : 'Google Agenda ophalen lukte niet. Probeer opnieuw.');
    } finally { setBusy(''); }
  };
  const outlook = async () => {
    if (!cfg?.msClientId) return setMsg('Eerst de Outlook-koppeling instellen (zie onderaan).');
    go(await outlookLoginUrl(cfg.msClientId));
  };
  const unlink = (src: 'google' | 'outlook') => {
    if (!agenda) return;
    const next = mergeSource(agenda, src, [], today);
    const linked = { ...(next.linked ?? {}) }; delete linked[src];
    update({ agenda: { ...next, linked } });
    setMsg(src === 'google' ? 'Google Agenda losgekoppeld.' : 'Outlook losgekoppeld.');
  };
  const saveOwn = async () => {
    const clean = { googleClientId: own.googleClientId?.trim(), msClientId: own.msClientId?.trim(), stravaWorker: own.stravaWorker?.trim().replace(/\/$/, '') };
    await saveConfig(clean); setCfg(await loadConfig()); setMsg('Instellingen bewaard op dit toestel.');
  };
  const ready = (v?: string) => (v ? '✓ ingesteld' : '— nog niet ingesteld');

  return (
    <View>
      <Text style={st.muted}>Koppel je accounts één keer; daarna haalt de app zelf je loopjes en afspraken op. Alleen lezen: de app verandert niets in je Strava of agenda. Alles blijft op dit toestel.</Text>

      <Label>Garmin via Strava</Label>
      <Card>
        <Text style={[st.line, { fontWeight: '800' }]}>{strava ? `Gekoppeld${strava.name ? ` als ${strava.name}` : ''}` : 'Niet gekoppeld'}</Text>
        <Text style={st.muted}>Garmin Connect stuurt elke loop automatisch door naar Strava (zet dat één keer aan in de Garmin Connect-app: Meer › Instellingen › Verbonden apps › Strava). De app haalt ze daar op, bepaalt je niveau en vinkt je trainingen af.</Text>
        {strava && <Text style={st.line}>Laatst bijgewerkt: {since(strava.lastSync)}</Text>}
        {strava ? <>
          <Pill solid label={sync.busy ? 'Bezig…' : 'Nu bijwerken'} style={{ marginTop: 10 }} onPress={sync.busy ? () => {} : sync.run} />
          <Pill label="Ontkoppel Strava" style={{ marginTop: 8 }} onPress={() => { update({ strava: undefined }); setMsg('Strava losgekoppeld. Trek eventueel ook de toegang in op strava.com › Instellingen › Mijn apps.'); }} />
        </> : <Pill solid label="Koppel met Strava" style={{ marginTop: 10 }} onPress={connectStrava} />}
        {sync.msg ? <Text style={st.ok}>{sync.msg}</Text> : null}
      </Card>

      <Label>Agenda</Label>
      <Card>
        <Text style={[st.line, { fontWeight: '800' }]}>Google Agenda {agenda?.linked?.google ? `· bijgewerkt ${prettyDate(agenda.linked.google)}` : ''}</Text>
        {agenda?.linked?.google ? <>
          <Pill solid label={busy === 'google' ? 'Bezig…' : 'Vernieuw'} style={{ marginTop: 8 }} onPress={() => google(true)} />
          <Pill label="Ontkoppel" style={{ marginTop: 8 }} onPress={() => unlink('google')} />
        </> : <Pill solid label={busy === 'google' ? 'Bezig…' : 'Verbind met Google Agenda'} style={{ marginTop: 8 }} onPress={() => google(false)} />}
        <Text style={[st.line, { fontWeight: '800', marginTop: 14 }]}>Outlook / Microsoft 365 {agenda?.linked?.outlook ? `· bijgewerkt ${prettyDate(agenda.linked.outlook)}` : ''}</Text>
        {agenda?.linked?.outlook ? <>
          <Pill solid label="Vernieuw" style={{ marginTop: 8 }} onPress={outlook} />
          <Pill label="Ontkoppel" style={{ marginTop: 8 }} onPress={() => unlink('outlook')} />
        </> : <Pill solid label="Verbind met Outlook" style={{ marginTop: 8 }} onPress={outlook} />}
        <Text style={st.muted}>Een Google-token is een uur geldig: tik op Vernieuw als je agenda veranderde. iCloud-agenda’s hebben geen koppeling voor webapps; gebruik daarvoor Doel › Agenda (bestand of link).</Text>
      </Card>
      {msg ? <Text style={st.ok}>{msg}</Text> : null}

      <Label>Instellen (eenmalig)</Label>
      <Text style={st.line}>Strava-tussenserver: {ready(cfg?.stravaWorker)}</Text>
      <Text style={st.line}>Google: {ready(cfg?.googleClientId)}</Text>
      <Text style={st.line}>Outlook: {ready(cfg?.msClientId)}</Text>
      <Text style={st.muted}>Deze waarden zijn geen wachtwoorden. Normaal staan ze in de app ingebouwd (GitHub-instellingen, zie README). Je kan ze ook hier invullen.</Text>
      <Pill label={setup ? 'Verberg' : 'Zelf invullen'} style={{ marginTop: 8 }} onPress={() => setSetup(!setup)} />
      {setup && <>
        <Label>Adres Strava-tussenserver</Label>
        <TextInput value={own.stravaWorker ?? ''} onChangeText={(t) => setOwn({ ...own, stravaWorker: t })} placeholder="https://running-coach-strava.….workers.dev" placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} style={st.input} />
        <Label>Google OAuth Client ID</Label>
        <TextInput value={own.googleClientId ?? ''} onChangeText={(t) => setOwn({ ...own, googleClientId: t })} placeholder="….apps.googleusercontent.com" placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} style={st.input} />
        <Label>Microsoft Application (client) ID</Label>
        <TextInput value={own.msClientId ?? ''} onChangeText={(t) => setOwn({ ...own, msClientId: t })} placeholder="xxxxxxxx-xxxx-…" placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} style={st.input} />
        <Pill solid label="Bewaar" style={{ marginTop: 10 }} onPress={saveOwn} />
        <Text style={st.muted}>Terugkeeradres voor Microsoft (Redirect URI, type “Single-page application”): {web ? callbackUrl() : '—'}</Text>
        <Text style={st.muted}>Toegestane oorsprong voor Google (Authorized JavaScript origin): {web ? window.location.origin : '—'}</Text>
      </>}
    </View>
  );
}
