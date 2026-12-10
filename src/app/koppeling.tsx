import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { mergeSource } from '@/domain/agenda';
import { INITIAL_URL, loadConfig } from '@/integrations/config';
import { fetchOutlookEvents, outlookFinish } from '@/integrations/outlook';
import { LINK_RETURN } from '@/integrations/useLinks';
import { exchangeCode, parseCallback, stravaApi, STRAVA_STATE } from '@/integrations/strava';
import { addDays } from '@/lib/calendar';
import { todayIso } from '@/lib/dates';
import { usePlan } from '@/state/PlanContext';
import { Heading, Kicker, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';

/** Landing page after signing in at Strava or Microsoft: store the connection, then back to Koppelingen. */
export default function Koppeling() {
  const { ready, update, agenda, goal, pickProfile, activeId } = usePlan();
  const [msg, setMsg] = useState('Koppeling afronden…');
  const [error, setError] = useState(false);
  const done = useRef(false);

  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    (async () => {
      const today = todayIso();
      const cfg = await loadConfig();
      const api = stravaApi(cfg);
      const strava = parseCallback(INITIAL_URL.hash, localStorage.getItem(STRAVA_STATE))
        ?? (api && 'clientId' in api ? await exchangeCode(api, INITIAL_URL.search, localStorage.getItem(STRAVA_STATE)) : undefined);
      if (strava) {
        localStorage.removeItem(STRAVA_STATE);
        if (strava.error || !strava.tokens) { setError(true); setMsg(strava.error ?? 'Koppelen mislukt.'); return; }
        update({ strava: { ...strava.tokens, connectedAt: today } });
        setMsg('Strava gekoppeld. Je loopjes worden opgehaald…');
      } else {
        const ms = cfg.msClientId ? await outlookFinish(cfg.msClientId, INITIAL_URL.search) : undefined;
        if (!ms) { setError(true); setMsg('Er viel hier niets af te ronden.'); return; }
        if (ms.error || !ms.token) { setError(true); setMsg(ms.error ?? 'Koppelen mislukt.'); return; }
        try {
          const to = goal.raceDate > addDays(today, 120) ? goal.raceDate : addDays(today, 120);
          const events = await fetchOutlookEvents(ms.token, addDays(today, -7), to);
          update({ agenda: mergeSource(agenda, 'outlook', events, today) });
          setMsg(`Outlook-agenda gekoppeld: ${events.length} afspraken.`);
        } catch { setError(true); setMsg('Inloggen lukte, maar je agenda ophalen niet. Probeer opnieuw.'); return; }
      }
      if (typeof window !== 'undefined') window.history.replaceState(null, '', window.location.pathname);
      pickProfile(activeId);
      const back = localStorage.getItem(LINK_RETURN);
      localStorage.removeItem(LINK_RETURN);
      setTimeout(() => router.replace((back && /^\/[a-z]/.test(back) ? back : '/settings/koppelingen') as never), 600);
    })();
  }, [ready, update, agenda, goal.raceDate, pickProfile, activeId]);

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
