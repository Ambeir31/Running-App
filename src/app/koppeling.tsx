import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { INITIAL_URL, loadConfig } from '@/integrations/config';
import { LINK_RETURN } from '@/integrations/useLinks';
import { GARMIN_STATE, parseGarminCallback } from '@/integrations/garmin';
import { exchangeCode, parseCallback, stravaApi, STRAVA_STATE } from '@/integrations/strava';
import { todayIso } from '@/lib/dates';
import { usePlan } from '@/state/PlanContext';
import { Heading, Kicker, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';

/** Landing page after signing in at Strava or Garmin: store the connection, then back to Koppelingen. */
export default function Koppeling() {
  const { ready, update, pickProfile, activeId } = usePlan();
  const [msg, setMsg] = useState('Koppeling afronden…');
  const [error, setError] = useState(false);
  const done = useRef(false);

  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    (async () => {
      const today = todayIso();
      const garmin = parseGarminCallback(INITIAL_URL.hash, localStorage.getItem(GARMIN_STATE));
      const cfg = await loadConfig();
      const api = stravaApi(cfg);
      const strava = garmin ? undefined : parseCallback(INITIAL_URL.hash, localStorage.getItem(STRAVA_STATE))
        ?? (api && 'clientId' in api ? await exchangeCode(api, INITIAL_URL.search, localStorage.getItem(STRAVA_STATE)) : undefined);
      if (garmin) {
        localStorage.removeItem(GARMIN_STATE);
        if (garmin.error || !garmin.key) { setError(true); setMsg(garmin.error ?? 'Koppelen mislukt.'); return; }
        update({ garmin: { key: garmin.key, connectedAt: today } });
        setMsg('Garmin Connect gekoppeld. Garmin stuurt je laatste 30 dagen binnen enkele minuten door.');
      } else if (strava) {
        localStorage.removeItem(STRAVA_STATE);
        if (strava.error || !strava.tokens) { setError(true); setMsg(strava.error ?? 'Koppelen mislukt.'); return; }
        update({ strava: { ...strava.tokens, connectedAt: today } });
        setMsg('Strava gekoppeld. Je loopjes worden opgehaald…');
      } else { setError(true); setMsg('Er viel hier niets af te ronden.'); return; }
      if (typeof window !== 'undefined') window.history.replaceState(null, '', window.location.pathname);
      pickProfile(activeId);
      const back = localStorage.getItem(LINK_RETURN);
      localStorage.removeItem(LINK_RETURN);
      setTimeout(() => router.replace((back && /^\/[a-z]/.test(back) ? back : '/settings/koppelingen') as never), 600);
    })();
  }, [ready, update, pickProfile, activeId]);

  return (
    <SafeAreaView style={{ flex: 1, padding: 22, justifyContent: 'center' }}>
      <Kicker>Koppeling</Kicker>
      <Heading size={40}>{error ? 'Niet gelukt' : 'Even geduld'}</Heading>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 }}>
        {!error && <ActivityIndicator color={colors.accent} />}
        <Text style={{ color: error ? colors.danger : colors.text, fontSize: 16, flex: 1 }}>{msg}</Text>
      </View>
      {error && <Pill solid label="Terug naar Koppelingen" style={{ marginTop: 18 }} onPress={() => { pickProfile(activeId); router.replace('/settings/koppelingen'); }} />}
    </SafeAreaView>
  );
}
