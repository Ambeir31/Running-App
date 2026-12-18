import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { loadConfig, ownConfig, patchConfig, randomId } from '@/integrations/config';
import { GARMIN_STATE, garminLoginUrl, LINK_RETURN, unlinkGarmin } from '@/integrations/garmin';
import { useLinks } from '@/integrations/useLinks';
import { useGarminSync, useStravaSync } from '@/integrations/useSync';
import { usePlan } from '@/state/PlanContext';
import { Card, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';
import { Label, st } from './common';
import { GarminSetup } from './GarminSetup';
import { IntervalsCard } from './IntervalsCard';
import { StravaSetup } from './StravaSetup';

const since = (ms?: number) => (ms ? new Date(ms).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'nog niet');

/**
 * Strava (Garmin forwards every activity to it) and Garmin Connect: link, fetch now, unlink; and a
 * fill-in-only setup while the bridge has no keys yet.
 */
export function LinksSection() {
  const { garmin, strava, update } = usePlan();
  const gsync = useGarminSync(true);
  const sync = useStravaSync(true);
  const links = useLinks();
  const [garminOn, setGarminOn] = useState<boolean | undefined>(undefined); // is Garmin set up on the bridge?
  const [stravaOn, setStravaOn] = useState<boolean | undefined>(undefined);
  const [direct, setDirect] = useState(false); // own Strava keys on this device
  const [showS, setShowS] = useState(false); const [showG, setShowG] = useState(false); // setup steps folded open
  const [own, setOwn] = useState<{ id: string; secret: string }>({ id: '', secret: '' });
  const [ownBridge, setOwnBridge] = useState('');
  const [adv, setAdv] = useState(false);
  const [msg, setMsg] = useState('');
  const [bridge, setBridge] = useState('');
  const [checking, setChecking] = useState(false);
  useEffect(() => { ownConfig().then((c) => { setOwnBridge(c.bridge ?? ''); setOwn({ id: c.stravaClientId ?? '', secret: c.stravaSecret ?? '' }); }); }, []);
  const check = async (manual?: 'garmin' | 'strava') => {
    setChecking(true);
    const c = await loadConfig();
    setBridge(c.bridge);
    type St = { garmin?: boolean; strava?: boolean };
    const st8: St = c.bridge ? await fetch(`${c.bridge}/status`, { cache: 'no-store' }).then((r) => r.json() as Promise<St>).catch((): St => ({})) : {};
    const on = !!st8.garmin;
    const sOn = !!st8.strava || !!c.stravaWorker || !!(c.stravaClientId && c.stravaSecret);
    // The bridge has the Strava keys but this build does not know yet: use it right away.
    if (st8.strava && !c.stravaWorker) await patchConfig({ stravaWorker: c.bridge });
    setGarminOn(on); setStravaOn(sOn); setChecking(false);
    if (manual === 'garmin') setMsg(on ? '✓ Garmin staat klaar op de tussenserver. Tik op “Koppel Garmin Connect”.' : 'Nog niet klaar: controleer de sleutels in GitHub en of de workflow groen is.');
    if (manual === 'strava') setMsg(sOn ? '✓ Strava staat klaar. Tik op “Koppel Strava”.' : 'Nog niet klaar: controleer STRAVA_CLIENT_ID en STRAVA_CLIENT_SECRET in GitHub en of de workflow groen is.');
  };
  useEffect(() => { const t = setTimeout(() => { check(); }, 0); return () => clearTimeout(t); }, []);

  const linkGarmin = async () => {
    const c = await loadConfig();
    if (!c.bridge) { setMsg('Vul eerst het adres van de tussenserver in (gevorderd, onderaan).'); setAdv(true); return; }
    const state = randomId(24);
    localStorage.setItem(GARMIN_STATE, state);
    localStorage.setItem(LINK_RETURN, '/settings/koppelingen');
    window.location.href = garminLoginUrl(c.bridge, state);
  };
  const unlink = async () => {
    const c = await loadConfig();
    if (garmin && c.bridge) await unlinkGarmin(c.bridge, garmin.key);
    update({ garmin: undefined }); setMsg('Garmin Connect losgekoppeld. De tussenserver heeft je gegevens gewist.');
  };
  const saveOwn = async () => {
    await patchConfig({ bridge: ownBridge.trim().replace(/\/$/, '') || undefined });
    setMsg('Bewaard op dit toestel.'); check();
  };
  const saveDirect = async () => {
    await patchConfig({ stravaClientId: own.id.trim() || undefined, stravaSecret: own.secret.trim() || undefined });
    setMsg('Strava-sleutels bewaard op dit toestel.'); check();
  };
  const linkStrava = async () => { const e = await links.strava('/settings/koppelingen'); if (e) setMsg(e); };

  return (
    <View>
      <Text style={st.muted}>Koppel één keer; daarna haalt de app zelf je loopjes op en vinkt ze af. Alleen lezen: de app verandert niets aan je gegevens elders. De koppeling hoort bij je profiel: met een account werkt ze op al je toestellen.</Text>

      <Label>Garmin via intervals.icu (gratis, aanbevolen)</Label>
      <IntervalsCard />

      <Label>Garmin via Strava (vraagt een Strava-abonnement)</Label>
      <Card>
        <Text style={[st.line, { fontWeight: '800' }]}>{strava ? `✓ Gekoppeld${strava.name ? ` als ${strava.name}` : ''}` : 'Niet gekoppeld'}</Text>
        {strava ? <>
          <Text style={st.muted}>Laatst bijgewerkt: {since(strava.lastSync)}. De app kijkt zelf bij het openen, hoogstens om de 15 minuten.</Text>
          <Pill solid label={sync.busy ? 'Bezig…' : 'Nu bijwerken'} style={{ marginTop: 10 }} onPress={sync.busy ? undefined : sync.run} />
          <Pill label="Ontkoppel" style={{ marginTop: 8 }} onPress={() => { update({ strava: undefined }); setMsg('Strava losgekoppeld.'); }} />
        </> : stravaOn ? <>
          <Text style={st.muted}>Log in bij Strava en geef toestemming. Daarna komen je Garmin-loopjes vanzelf binnen: niveau bijgewerkt, trainingen afgevinkt.</Text>
          <Pill solid label="Koppel Strava" style={{ marginTop: 10 }} onPress={linkStrava} />
        </> : stravaOn === undefined ? <Text style={st.muted}>Even kijken of de tussenserver klaar is…</Text>
          : showS ? <StravaSetup bridge={bridge} checking={checking} onCheck={() => check('strava')} />
          : <>
            <Text style={st.muted}>Sinds juni 2026 vraagt Strava een betalend abonnement om een eigen API-app te gebruiken.</Text>
            <Pill label="Toon stappenplan" style={{ marginTop: 10 }} onPress={() => setShowS(true)} />
          </>}
        {sync.msg ? <Text style={st.ok}>{sync.msg}</Text> : null}
      </Card>

      <Label>Garmin Connect (rechtstreeks, vraagt goedkeuring van Garmin)</Label>
      <Card>
        <Text style={[st.line, { fontWeight: '800' }]}>{garmin ? '✓ Gekoppeld' : 'Niet gekoppeld'}</Text>
        {garmin ? <>
          <Text style={st.muted}>Laatst opgehaald: {since(garmin.lastSync)}. De app kijkt zelf bij het openen, hoogstens om de 15 minuten. Met een account werkt de koppeling op al je toestellen.</Text>
          <Pill solid label={gsync.busy ? 'Bezig…' : 'Nu ophalen'} style={{ marginTop: 10 }} onPress={gsync.busy ? undefined : gsync.run} />
          <Pill label="Ontkoppel" style={{ marginTop: 8 }} onPress={unlink} />
        </> : garminOn ? <>
          <Text style={st.muted}>Log in bij Garmin en geef toestemming. Daarna komt alles van je horloge vanzelf binnen.</Text>
          <Pill solid label="Koppel Garmin Connect" style={{ marginTop: 10 }} onPress={linkGarmin} />
        </> : garminOn === undefined ? <Text style={st.muted}>Even kijken of de tussenserver klaar is…</Text>
          : showG ? <GarminSetup bridge={bridge} checking={checking} onCheck={() => check('garmin')} />
          : <>
            <Text style={st.muted}>Vraagt goedkeuring van Garmin (Garmin Connect Developer Program, voor bedrijven).</Text>
            <Pill label="Toon stappenplan" style={{ marginTop: 10 }} onPress={() => setShowG(true)} />
          </>}
        {gsync.msg ? <Text style={st.ok}>{gsync.msg}</Text> : null}
      </Card>

      {msg ? <Text style={st.ok}>{msg}</Text> : null}

      <Text onPress={() => setAdv(!adv)} accessibilityRole="button" style={{ color: colors.muted, fontWeight: '700', marginTop: 22, textDecorationLine: 'underline' }}>{adv ? 'Verberg gevorderde instellingen' : 'Gevorderd: adres tussenserver of eigen Strava-sleutels'}</Text>
      {adv && <>
        <Label>Adres tussenserver (accounts en Garmin)</Label>
        <TextInput value={ownBridge} onChangeText={setOwnBridge} placeholder={bridge || 'https://….workers.dev'} placeholderTextColor={colors.muted} autoCapitalize="none" style={st.input} />
        <Pill label="Bewaar" style={{ marginTop: 10 }} onPress={saveOwn} />
        <Text style={st.muted}>Leeg laten = het ingebouwde adres. Alleen op dit toestel.</Text>
        <Text onPress={() => setDirect(!direct)} accessibilityRole="button" style={{ color: colors.muted, fontWeight: '700', marginTop: 18, textDecorationLine: 'underline' }}>Strava zonder tussenserver (sleutels enkel op dit toestel)</Text>
        {direct && <>
          <Text style={st.muted}>Werkt alleen op dit toestel: op een ander toestel kan de app je Strava-koppeling dan niet vernieuwen. De tussenserver (stappenplan hierboven) is beter.</Text>
          <Label>Strava Client ID</Label>
          <TextInput value={own.id} onChangeText={(x) => setOwn({ ...own, id: x.replace(/\D/g, '') })} keyboardType="number-pad" autoCapitalize="none" style={st.input} />
          <Label>Strava Client Secret</Label>
          <TextInput value={own.secret} onChangeText={(x) => setOwn({ ...own, secret: x.trim() })} secureTextEntry autoCapitalize="none" style={st.input} />
          <Pill label="Bewaar Strava-sleutels" style={{ marginTop: 10 }} onPress={saveDirect} />
        </>}
      </>}
    </View>
  );
}
