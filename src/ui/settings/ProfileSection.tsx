import { router } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { copyText } from '@/routes/share';
import { usePlan } from '@/state/PlanContext';
import { Card, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';
import { Label, st } from './common';

export function ProfileSection() {
  const { profiles, activeId, renameProfile, deleteProfile, exportProfile, importProfile, openPicker } = usePlan();
  const current = profiles.find((p) => p.id === activeId)?.name ?? '';
  const [name, setName] = useState(current);
  const [importText, setImportText] = useState(''); const [confirmDel, setConfirmDel] = useState(false); const [msg, setMsg] = useState('');
  return (
    <View>
      <Label>Naam van dit profiel</Label>
      <TextInput value={name} onChangeText={setName} style={st.input} />
      <Pill label="Hernoemen" style={{ marginTop: 10 }} onPress={() => { renameProfile(activeId, name); setMsg('Naam bijgewerkt.'); }} />

      <Label>Meeverhuizen of back-up</Label>
      <Text style={st.muted}>Op elk toestel inloggen kan met een account (Instellingen › Account). Zonder account kan je hier een back-up maken en die op een ander toestel importeren.</Text>
      <Pill label="Exporteer dit profiel" style={{ marginTop: 10 }} onPress={() => copyText('Mijn profiel', exportProfile()).then((ok) => setMsg(ok ? 'Profiel gekopieerd: plak het op je andere toestel bij Importeer.' : 'Profiel gedeeld of gedownload.'))} />
      <TextInput value={importText} onChangeText={setImportText} multiline placeholder="Plak hier een geëxporteerd profiel" placeholderTextColor={colors.muted} style={[st.input, { marginTop: 14, minHeight: 70 }]} />
      <Pill label="Importeer (vervangt dit profiel)" disabled={!importText.trim()} style={{ marginTop: 10 }} onPress={() => { setMsg(importProfile(importText) ? 'Profiel geïmporteerd.' : 'Dat is geen geldig profiel.'); setImportText(''); }} />

      <Label>Wissen</Label>
      {confirmDel ? (
        <Card style={{ borderColor: colors.danger, borderWidth: 2 }}>
          <Text style={[st.muted, { color: colors.text }]}>Dit profiel en zijn schema, feedback en logboek definitief wissen?</Text>
          <Pill solid label="Ja, wis dit profiel" style={{ marginTop: 10 }} onPress={() => { setConfirmDel(false); deleteProfile(activeId); }} />
          <Pill label="Annuleren" style={{ marginTop: 8 }} onPress={() => setConfirmDel(false)} />
        </Card>
      ) : <Pill label="Wis dit profiel" onPress={() => setConfirmDel(true)} />}
      <Text style={st.muted}>Andere profielen wis je via Profielen beheren.</Text>
      <Pill label="Profielen beheren" style={{ marginTop: 10 }} onPress={() => { router.push('/profiles?beheer=1'); openPicker(); }} />
      {msg ? <Text style={st.ok}>{msg}</Text> : null}
    </View>
  );
}
