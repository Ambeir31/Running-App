import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { credentialProblem } from '@/integrations/account';
import { usePlan } from '@/state/PlanContext';
import { Card, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';
import { Label, st } from './common';

const when = (ms?: number) => (ms ? new Date(ms).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

/** Account of this profile: make one, see that it is saved, log out, change the password, delete it. */
export function AccountSection() {
  const { account, sync, syncNow, relogin, logout, changePw, removeAccount } = usePlan();
  const [pass, setPass] = useState(''); const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const [open, setOpen] = useState<'' | 'pw' | 'out' | 'del'>('');
  const run = async (f: () => Promise<string | undefined>, ok: string) => {
    if (busy) return; setBusy(true); setErr(''); setMsg('');
    const e = await f(); setBusy(false);
    if (e) setErr(e); else { setMsg(ok); setPass(''); setNext(''); setOpen(''); }
  };

  if (!account) return <CreateAccountForm />;

  return (
    <View>
      <Card>
        <Text style={[st.line, { fontWeight: '800' }]}>✓ Ingelogd als {account.user}</Text>
        <Text style={st.muted}>
          {sync.state === 'busy' ? 'Bezig met bewaren…'
            : sync.state === 'error' ? `Niet bewaard: ${sync.msg ?? ''} De app probeert het opnieuw bij de volgende wijziging.`
            : sync.state === 'relogin' ? sync.msg
            : `Alles online bewaard${sync.at ? ` (${when(sync.at)})` : ''}. Op een ander toestel: Profielen › Inloggen.`}
        </Text>
        {sync.state === 'relogin' ? <>
          <TextInput value={pass} onChangeText={setPass} secureTextEntry placeholder="Wachtwoord" placeholderTextColor={colors.muted} style={[st.input, { marginTop: 10 }]} />
          <Pill solid label="Opnieuw inloggen" style={{ marginTop: 10 }} onPress={() => run(() => relogin(pass), 'Weer ingelogd.')} />
        </> : <Pill label="Nu synchroniseren" style={{ marginTop: 10 }} onPress={syncNow} />}
      </Card>

      <Label>Wachtwoord wijzigen</Label>
      {open === 'pw' ? <>
        <TextInput value={pass} onChangeText={setPass} secureTextEntry placeholder="Huidig wachtwoord" placeholderTextColor={colors.muted} style={st.input} />
        <TextInput value={next} onChangeText={setNext} secureTextEntry autoComplete="new-password" placeholder="Nieuw wachtwoord (min. 8 tekens)" placeholderTextColor={colors.muted} style={[st.input, { marginTop: 8 }]} />
        <Pill solid label="Wijzig wachtwoord" style={{ marginTop: 10 }} onPress={() => run(() => changePw(pass, next), 'Wachtwoord gewijzigd.')} />
        <Pill label="Annuleren" style={{ marginTop: 8 }} onPress={() => setOpen('')} />
      </> : <Pill label="Wachtwoord wijzigen" onPress={() => setOpen('pw')} />}

      <Label>Uitloggen</Label>
      {open === 'out' ? (
        <Card>
          <Text style={[st.muted, { color: colors.text }]}>Je gegevens worden eerst bewaard. Daarna verdwijnt dit profiel van dit toestel; online blijft alles staan.</Text>
          <Pill solid label="Uitloggen" style={{ marginTop: 10 }} onPress={() => run(async () => { await logout(); return undefined; }, '')} />
          <Pill label="Annuleren" style={{ marginTop: 8 }} onPress={() => setOpen('')} />
        </Card>
      ) : <Pill label="Uitloggen op dit toestel" onPress={() => setOpen('out')} />}

      <Label>Account verwijderen</Label>
      {open === 'del' ? (
        <Card style={{ borderColor: colors.danger, borderWidth: 1 }}>
          <Text style={[st.muted, { color: colors.text }]}>Je account en alle online gegevens worden definitief gewist, en Garmin wordt ontkoppeld. Bevestig met je wachtwoord.</Text>
          <TextInput value={pass} onChangeText={setPass} secureTextEntry placeholder="Wachtwoord" placeholderTextColor={colors.muted} style={[st.input, { marginTop: 10 }]} />
          <Pill solid label="Ja, verwijder alles" style={{ marginTop: 10 }} onPress={() => run(() => removeAccount(pass), '')} />
          <Pill label="Annuleren" style={{ marginTop: 8 }} onPress={() => setOpen('')} />
        </Card>
      ) : <Pill label="Account verwijderen" onPress={() => setOpen('del')} />}

      {err ? <Text style={[st.ok, { color: colors.danger }]}>{err}</Text> : null}
      {msg ? <Text style={st.ok}>{msg}</Text> : null}
    </View>
  );
}

/** Make an account for the active profile (also used at the end of the intake). */
export function CreateAccountForm({ intro = true }: { intro?: boolean }) {
  const { createAccount } = usePlan();
  const [user, setUser] = useState(''); const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const go = async () => {
    const p = credentialProblem(user, pass);
    if (p) { setErr(p); return; }
    setBusy(true); setErr('');
    const e = await createAccount(user, pass);
    setBusy(false);
    if (e) setErr(e); else { setMsg('Account gemaakt. Dit profiel wordt nu online bewaard.'); setPass(''); }
  };
  return (
    <View>
      {intro && <Text style={st.muted}>Met een account staat dit profiel (doel, schema, logboek, Garmin-koppeling) veilig online. Log op een ander toestel in met dezelfde gegevens en alles staat er.</Text>}
      <Label>Gebruikersnaam of e-mailadres</Label>
      <TextInput value={user} onChangeText={setUser} autoCapitalize="none" autoCorrect={false} autoComplete="username" placeholder="bv. sam of sam@mail.be" placeholderTextColor={colors.muted} style={st.input} />
      <Label>Wachtwoord (minstens 8 tekens)</Label>
      <TextInput value={pass} onChangeText={setPass} secureTextEntry autoComplete="new-password" onSubmitEditing={go} style={st.input} />
      <Pill solid={intro} label={busy ? 'Bezig…' : 'Maak account en bewaar online'} style={{ marginTop: 14 }} onPress={busy ? undefined : go} />
      <Text style={st.muted}>Noteer je wachtwoord goed: er is geen e-mail om het te herstellen.</Text>
      {err ? <Text style={[st.ok, { color: colors.danger }]}>{err}</Text> : null}
      {msg ? <Text style={st.ok}>{msg}</Text> : null}
    </View>
  );
}
