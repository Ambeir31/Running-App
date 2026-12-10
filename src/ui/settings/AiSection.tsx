import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { loadConfig, patchConfig } from '@/integrations/config';
import { Card, Pill } from '@/ui/components';
import { Do, OpenButton, PasteField } from '@/ui/wizard/parts';
import { colors } from '@/ui/theme';
import { st } from './common';

/** Own Claude API key, step by step, for the one-tap coach check. */
export function AiSection() {
  const [has, setHas] = useState(false);
  const [key, setKey] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => { loadConfig().then((c) => setHas(!!c.claudeKey)); }, []);
  const save = async () => {
    const k = key.trim();
    if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(k)) return setMsg('Dit lijkt geen Claude-sleutel. Hij begint met sk-ant-.');
    await patchConfig({ claudeKey: k }); setHas(true); setKey(''); setMsg('Bewaard. Bij Schema › Coachcontrole staat nu de knop “Laat AI nakijken en pas aan”.');
  };
  return (
    <View>
      <Text style={st.muted}>Met je eigen Claude-sleutel laat je je schema met één knop nakijken. De aanpassingen komen meteen in je schema, en je kan ze altijd ongedaan maken.</Text>
      {has ? (
        <Card style={{ marginTop: 14 }}>
          <Text style={[st.line, { fontWeight: '800' }]}>✓ AI-coach staat aan</Text>
          <Pill label="Sleutel verwijderen" style={{ marginTop: 10 }} onPress={async () => { await patchConfig({ claudeKey: undefined }); setHas(false); setMsg('Sleutel verwijderd van dit toestel.'); }} />
        </Card>
      ) : (
        <Card style={{ marginTop: 14 }}>
          <Do n={1}>Maak een account bij Claude (het platform voor ontwikkelaars, los van de Claude-app) en log in.</Do>
          <OpenButton label="Open platform.claude.com" url="https://platform.claude.com" />
          <Do n={2}>Zet een klein tegoed op je account (bv. $5). Eén controle kost ongeveer 10 à 30 cent.</Do>
          <OpenButton label="Open Billing" url="https://platform.claude.com/settings/billing" />
          <Do n={3}>Maak een sleutel: “Create Key”, geef hem de naam Running Coach en kopieer hem.</Do>
          <OpenButton label="Open API keys" url="https://platform.claude.com/settings/keys" />
          <Do n={4}>Plak hem hieronder en tik op Bewaar.</Do>
          <PasteField label="Claude-sleutel" value={key} onChange={setKey} placeholder="sk-ant-…" secret />
          <Pill solid label="Bewaar" style={{ marginTop: 12 }} disabled={!key.trim()} onPress={save} />
        </Card>
      )}
      {msg ? <Text style={st.ok}>{msg}</Text> : null}
      <Text style={[st.muted, { marginTop: 14 }]}>De sleutel blijft enkel op dit toestel en gaat niet mee in een profielexport. Bij elke controle stuurt de app je schema en je doel (zonder je naam) naar Claude.</Text>
      <Text style={[st.muted, { color: colors.muted }]}>Zonder sleutel kan het ook: Schema › Coachcontrole › “Laat AI nakijken”, plak de vraag in een chat en plak het antwoord terug.</Text>
    </View>
  );
}
