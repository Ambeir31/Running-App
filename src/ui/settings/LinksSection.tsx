import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { loadConfig, ownConfig, patchConfig, randomId } from '@/integrations/config';
import { GARMIN_STATE, garminLoginUrl, LINK_RETURN, unlinkGarmin } from '@/integrations/garmin';
import { useGarminSync } from '@/integrations/useSync';
import { usePlan } from '@/state/PlanContext';
import { Card, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';
import { Label, st } from './common';
import { GarminSetup } from './GarminSetup';

const since = (ms?: number) => (ms ? new Date(ms).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'nog niet');

/** Garmin Connect: link, fetch now, unlink; and a fill-in-only setup while the bridge has no Garmin keys yet. */
export function LinksSection() {
  const { garmin, update } = usePlan();
  const gsync = useGarminSync(true);
  const [garminOn, setGarminOn] = useState<boolean | undefined>(undefined); // is Garmin set up on the bridge?
  const [ownBridge, setOwnBridge] = useState('');
  const [adv, setAdv] = useState(false);
  const [msg, setMsg] = useState('');
  const [bridge, setBridge] = useState('');
  const [checking, setChecking] = useState(false);
  useEffect(() => { ownConfig().then((c) => setOwnBridge(c.bridge ?? c.stravaWorker ?? '')); }, []);
  const check = async (manual = false) => {
    setChecking(true);
    const c = await loadConfig();
    setBridge(c.bridge);
    let on = false;
    if (c.bridge) on = await fetch(`${c.bridge}/status`, { cache: 'no-store' }).then((r) => r.json()).then((j: { garmin?: boolean }) => !!j.garmin).catch(() => false);
    setGarminOn(on); setChecking(false);
    if (manual) setMsg(on ? '✓ Garmin staat klaar op de tussenserver. Tik op “Koppel Garmin Connect”.' : 'Nog niet klaar: controleer de sleutels in GitHub en of de workflow groen is.');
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
    await patchConfig({ bridge: ownBridge.trim().replace(/\/$/, '') || undefined, stravaWorker: undefined });
    setMsg('Bewaard op dit toestel.'); check();
  };

  return (
    <View>
      <Text style={st.muted}>Koppel je Garmin-horloge één keer; daarna haalt de app zelf je loopjes, andere sporten, slaap en herstel op. Alleen lezen: de app verandert niets in Garmin Connect.</Text>

      <Label>Garmin Connect</Label>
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
          : <GarminSetup bridge={bridge} checking={checking} onCheck={() => check(true)} />}
        {gsync.msg ? <Text style={st.ok}>{gsync.msg}</Text> : null}
      </Card>

      {msg ? <Text style={st.ok}>{msg}</Text> : null}

      <Text onPress={() => setAdv(!adv)} accessibilityRole="button" style={{ color: colors.muted, fontWeight: '700', marginTop: 22, textDecorationLine: 'underline' }}>{adv ? 'Verberg gevorderde instellingen' : 'Gevorderd: adres tussenserver'}</Text>
      {adv && <>
        <Label>Adres tussenserver (accounts en Garmin)</Label>
        <TextInput value={ownBridge} onChangeText={setOwnBridge} placeholder={bridge || 'https://….workers.dev'} placeholderTextColor={colors.muted} autoCapitalize="none" style={st.input} />
        <Pill label="Bewaar" style={{ marginTop: 10 }} onPress={saveOwn} />
        <Text style={st.muted}>Leeg laten = het ingebouwde adres. Alleen op dit toestel.</Text>
      </>}
    </View>
  );
}
