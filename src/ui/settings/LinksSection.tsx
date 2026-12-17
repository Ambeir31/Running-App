import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { IntegrationConfig, loadConfig, ownConfig, randomId, saveConfig } from '@/integrations/config';
import { GARMIN_STATE, garminLoginUrl, unlinkGarmin } from '@/integrations/garmin';
import { LINK_RETURN } from '@/integrations/useLinks';
import { useGarminSync, useStravaSync } from '@/integrations/useSync';
import { usePlan } from '@/state/PlanContext';
import { Card, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';
import { Label, st } from './common';

const since = (ms?: number) => (ms ? new Date(ms).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'nog niet');
const wizard = (wat: string) => router.push(`/koppelen?wat=${wat}&na=${encodeURIComponent('/settings/koppelingen')}`);

/** Status per connection. Not connected yet: one button that opens the step-by-step helper. */
export function LinksSection() {
  const { strava, garmin, update } = usePlan();
  const sync = useStravaSync(true);
  const gsync = useGarminSync(true);
  const [garminOn, setGarminOn] = useState<boolean | undefined>(undefined); // is Garmin set up on the bridge?
  const [own, setOwn] = useState<Partial<IntegrationConfig>>({});
  const [adv, setAdv] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => { ownConfig().then(setOwn); }, []);
  useEffect(() => {
    loadConfig().then((c) => (c.stravaWorker ? fetch(`${c.stravaWorker}/status`).then((r) => r.json()).then((j: { garmin?: boolean }) => setGarminOn(!!j.garmin)) : setGarminOn(false))).catch(() => setGarminOn(false));
  }, []);

  const linkGarmin = async () => {
    const c = await loadConfig();
    if (!c.stravaWorker) { setMsg('Vul eerst het adres van de tussenserver in (gevorderd, onderaan).'); setAdv(true); return; }
    const state = randomId(24);
    localStorage.setItem(GARMIN_STATE, state);
    localStorage.setItem(LINK_RETURN, '/settings/koppelingen');
    window.location.href = garminLoginUrl(c.stravaWorker, state);
  };
  const unlink = async () => {
    const c = await loadConfig();
    if (garmin && c.stravaWorker) await unlinkGarmin(c.stravaWorker, garmin.key);
    update({ garmin: undefined }); setMsg('Garmin Connect losgekoppeld. De tussenserver heeft je gegevens gewist.');
  };

  const saveOwn = async () => {
    await saveConfig({ ...own, stravaWorker: own.stravaWorker?.trim().replace(/\/$/, '') || undefined });
    await loadConfig(); setMsg('Bewaard op dit toestel.');
  };

  return (
    <View>
      <Text style={st.muted}>Koppel je apps één keer; daarna haalt de app zelf je loopjes op. Alleen lezen: de app verandert niets in Strava.</Text>
      <Pill solid label="Stap voor stap koppelen" style={{ marginTop: 14 }} onPress={() => router.push(`/koppelen?na=${encodeURIComponent('/settings/koppelingen')}`)} />

      <Label>Garmin Connect (rechtstreeks)</Label>
      <Card>
        <Text style={[st.line, { fontWeight: '800' }]}>{garmin ? '✓ Gekoppeld' : 'Niet gekoppeld'}</Text>
        {garmin ? <>
          <Text style={st.muted}>Laatst opgehaald: {since(garmin.lastSync)}. Alles van je horloge: loopjes, andere sporten, slaap, HRV, rusthartslag en stress.</Text>
          <Pill solid label={gsync.busy ? 'Bezig…' : 'Nu ophalen'} style={{ marginTop: 10 }} onPress={gsync.busy ? undefined : gsync.run} />
          <Pill label="Ontkoppel" style={{ marginTop: 8 }} onPress={unlink} />
        </> : garminOn ? <>
          <Text style={st.muted}>Log in bij Garmin en geef toestemming. Daarna komt alles van je horloge vanzelf binnen.</Text>
          <Pill solid label="Koppel Garmin Connect" style={{ marginTop: 10 }} onPress={linkGarmin} />
        </> : <>
          <Text style={st.muted}>{garminOn === undefined ? 'Even kijken of de tussenserver klaar is…' : 'Nog niet beschikbaar: hiervoor is goedkeuring van Garmin nodig (Garmin Connect Developer Program) en de Garmin-sleutels op de tussenserver. Zie de README, “Garmin Connect rechtstreeks”. Tot dan werkt Garmin via Strava hieronder.'}</Text>
        </>}
        {gsync.msg ? <Text style={st.ok}>{gsync.msg}</Text> : null}
      </Card>

      <Label>Garmin via Strava</Label>
      <Card>
        <Text style={[st.line, { fontWeight: '800' }]}>{strava ? `✓ Gekoppeld${strava.name ? ` als ${strava.name}` : ''}` : 'Niet gekoppeld'}</Text>
        {strava ? <>
          <Text style={st.muted}>Laatst bijgewerkt: {since(strava.lastSync)}. De app kijkt zelf bij het openen, hoogstens om de 15 minuten.</Text>
          <Pill solid label={sync.busy ? 'Bezig…' : 'Nu bijwerken'} style={{ marginTop: 10 }} onPress={sync.busy ? undefined : sync.run} />
          <Pill label="Ontkoppel" style={{ marginTop: 8 }} onPress={() => { update({ strava: undefined }); setMsg('Strava losgekoppeld.'); }} />
        </> : <>
          <Text style={st.muted}>Je Garmin-loopjes komen vanzelf binnen: niveau bijgewerkt, trainingen afgevinkt.</Text>
          <Pill solid label="Koppel Garmin" style={{ marginTop: 10 }} onPress={() => wizard('strava')} />
        </>}
        {sync.msg ? <Text style={st.ok}>{sync.msg}</Text> : null}
      </Card>

      {msg ? <Text style={st.ok}>{msg}</Text> : null}

      <Text onPress={() => setAdv(!adv)} accessibilityRole="button" style={{ color: colors.muted, fontWeight: '700', marginTop: 22, textDecorationLine: 'underline' }}>{adv ? 'Verberg gevorderde instellingen' : 'Gevorderd: sleutels zelf beheren'}</Text>
      {adv && <>
        <Label>Strava Client ID</Label>
        <TextInput value={own.stravaClientId ?? ''} onChangeText={(t) => setOwn({ ...own, stravaClientId: t.replace(/\D/g, '') })} keyboardType="number-pad" autoCapitalize="none" style={st.input} />
        <Label>Strava Client Secret</Label>
        <TextInput value={own.stravaSecret ?? ''} onChangeText={(t) => setOwn({ ...own, stravaSecret: t.trim() })} secureTextEntry autoCapitalize="none" style={st.input} />
        <Label>Of: adres tussenserver (Strava en Garmin)</Label>
        <TextInput value={own.stravaWorker ?? ''} onChangeText={(t) => setOwn({ ...own, stravaWorker: t })} placeholder="https://….workers.dev" placeholderTextColor={colors.muted} autoCapitalize="none" style={st.input} />
        <Pill label="Bewaar" style={{ marginTop: 10 }} onPress={saveOwn} />
        <Text style={st.muted}>Alles blijft op dit toestel en gaat niet mee in een profielexport.</Text>
      </>}
    </View>
  );
}
