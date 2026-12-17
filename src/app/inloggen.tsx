import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { credentialProblem } from '@/integrations/account';
import { usePlan } from '@/state/PlanContext';
import { Heading, Kicker, Pill } from '@/ui/components';
import { Label, st } from '@/ui/settings/common';
import { colors } from '@/ui/theme';

/** Log in on this device: the profile with its goal, plan, logbook and Garmin link comes from the account. */
export default function Inloggen() {
  const { login } = usePlan();
  const [user, setUser] = useState(''); const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const go = async () => {
    const p = credentialProblem(user, pass);
    if (p) { setErr(p); return; }
    setBusy(true); setErr('');
    const e = await login(user, pass);
    setBusy(false);
    if (e) setErr(e); else router.replace('/');
  };
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{ padding: 22, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Kicker style={{ marginTop: 30 }}>Running coach</Kicker>
        <Heading size={34}>Inloggen</Heading>
        <Text style={st.muted}>Log in met je account: je profiel, schema, logboek en Garmin-koppeling staan meteen op dit toestel.</Text>
        <Label>Gebruikersnaam of e-mailadres</Label>
        <TextInput value={user} onChangeText={setUser} autoFocus autoCapitalize="none" autoCorrect={false} autoComplete="username" style={st.input} />
        <Label>Wachtwoord</Label>
        <TextInput value={pass} onChangeText={setPass} secureTextEntry autoComplete="current-password" onSubmitEditing={go} style={st.input} />
        {err ? <Text style={[st.ok, { color: colors.danger }]}>{err}</Text> : null}
        <Pill solid label={busy ? 'Bezig…' : 'Inloggen'} style={{ marginTop: 18 }} onPress={busy ? undefined : go} />
        <Pill label="Terug" style={{ marginTop: 8 }} onPress={() => (router.canGoBack() ? router.back() : router.replace('/profiles'))} />
      </ScrollView>
    </SafeAreaView>
  );
}
