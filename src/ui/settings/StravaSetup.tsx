import { Linking, Text, View } from 'react-native';
import { Pill } from '@/ui/components';
import { st } from './common';
import { Copy, REPO, Step } from './GarminSetup';

/**
 * Fill-in-only setup for Strava through the bridge: Garmin sends every activity to Strava, the bridge keeps
 * Strava's secret. The person only pastes their own Client ID and Client Secret into GitHub, never in a chat.
 */
export function StravaSetup({ bridge, onCheck, checking }: { bridge: string; onCheck: () => void; checking: boolean }) {
  const open = (url: string) => Linking.openURL(url);
  const host = bridge.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  return (
    <View style={{ marginTop: 6 }}>
      <Text style={st.muted}>Gratis, geen Strava Premium nodig. Jij vult enkel je eigen Strava-sleutels in, in GitHub. Plak ze nooit in een chat.</Text>

      <Step n={1} title="Garmin naar Strava laten doorsturen">
        <Text style={st.muted}>In de Garmin Connect-app: Meer › Instellingen › Verbonden apps › Strava › Verbinden. Vanaf dan staat elke activiteit van je horloge ook op Strava.</Text>
      </Step>

      <Step n={2} title="Strava: maak een API-app">
        <Text style={st.muted}>Vul in: een naam (bv. Running Coach), categorie “Training”, website = het adres van deze app, en bij Authorization Callback Domain het adres hieronder. Upload daarna een willekeurig icoon.</Text>
        {host ? <Copy label="Authorization Callback Domain" value={host} /> : <Text style={st.muted}>Het adres van de tussenserver is nog niet bekend.</Text>}
        <Copy label="Website" value="https://ambeir31.github.io/Running-App/" />
        <Pill label="Open Strava API-instellingen" style={{ marginTop: 8 }} onPress={() => open('https://www.strava.com/settings/api')} />
        <Text style={st.muted}>Daar zie je nu je Client ID (een getal) en je Client Secret (tik op “Show”).</Text>
      </Step>

      <Step n={3} title="GitHub: variabele STRAVA_CLIENT_ID">
        <Text style={st.muted}>Naam: STRAVA_CLIENT_ID · Waarde: je Client ID.</Text>
        <Copy label="Naam" value="STRAVA_CLIENT_ID" />
        <Pill label="Open GitHub-variabelen" style={{ marginTop: 8 }} onPress={() => open(`${REPO}/settings/variables/actions/new`)} />
      </Step>

      <Step n={4} title="GitHub: geheim STRAVA_CLIENT_SECRET">
        <Text style={st.muted}>Naam: STRAVA_CLIENT_SECRET · Waarde: je Client Secret.</Text>
        <Copy label="Naam" value="STRAVA_CLIENT_SECRET" />
        <Pill label="Open GitHub-geheimen" style={{ marginTop: 8 }} onPress={() => open(`${REPO}/settings/secrets/actions/new`)} />
      </Step>

      <Step n={5} title="Tussenserver opnieuw uitrollen">
        <Text style={st.muted}>Tik op “Run workflow” en wacht ± 2 minuten tot alles groen is (de app wordt ook opnieuw gebouwd).</Text>
        <Pill label="Open de workflow" style={{ marginTop: 8 }} onPress={() => open(`${REPO}/actions/workflows/deploy-strava-worker.yml`)} />
      </Step>

      <Step n={6} title="Controleer en koppel">
        <Pill solid label={checking ? 'Even kijken…' : 'Controleer'} style={{ marginTop: 8 }} onPress={checking ? undefined : onCheck} />
      </Step>
    </View>
  );
}
