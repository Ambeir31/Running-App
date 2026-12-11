import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { appBase, callbackUrl, IntegrationConfig, loadConfig, patchConfig } from '@/integrations/config';
import { stravaApi } from '@/integrations/strava';
import { LINK_KINDS, LinkKind } from '@/integrations/linkKinds';
import { useLinks } from '@/integrations/useLinks';
import { usePlan } from '@/state/PlanContext';
import { Card, Heading, Kicker, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';
import { CopyBox, Do, OpenButton, PasteField } from '@/ui/wizard/parts';

const TITLE: Record<LinkKind, string> = { strava: 'Garmin via Strava' };
const web = Platform.OS === 'web';

/**
 * Step-by-step helper: one small step per screen, values to copy, fields to paste, and the
 * connection is made at the end. `wat` lists what to connect (comma separated), `na` where to go after.
 */
export default function Koppelen() {
  const p = useLocalSearchParams<{ wat?: string; na?: string; i?: string }>();
  const kinds = (p.wat ?? '').split(',').filter((k): k is LinkKind => LINK_KINDS.some((x) => x.id === k));
  const after = p.na && /^\/[a-z]?/.test(p.na) ? p.na : '/';
  const [pick, setPick] = useState<LinkKind[]>([]);
  const [idx, setIdx] = useState(() => Math.min(Number(p.i ?? 0) || 0, Math.max(0, kinds.length - 1)));
  const [step, setStep] = useState(0);
  const [cfg, setCfg] = useState<IntegrationConfig | null>(null);
  useEffect(() => { loadConfig().then(setCfg); }, []);
  const { strava } = usePlan();

  const close = () => router.replace(after as never);
  if (!kinds.length) {
    // Step 0: what do you want to connect?
    return (
      <Shell title="Koppelen" kicker="Wat wil je koppelen?" onClose={close}>
        <Text style={s.lead}>Kies wat je wil koppelen. Daarna helpt de app je stap voor stap; je hoeft alleen te tikken, te kopiëren en te plakken.</Text>
        {LINK_KINDS.map((k) => {
          const on = pick.includes(k.id);
          return (
            <Pressable key={k.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setPick(on ? pick.filter((x) => x !== k.id) : [...pick, k.id])} style={[s.choice, on && s.choiceOn]}>
              <View style={[s.check, on && { backgroundColor: colors.accent, borderColor: colors.accent }]}>{on && <Text style={{ color: colors.onAccent, fontWeight: '700' }}>✓</Text>}</View>
              <View style={{ flex: 1 }}><Text style={s.choiceTitle}>{k.label}</Text><Text style={s.muted}>{k.hint}</Text></View>
            </Pressable>
          );
        })}
        <Pill solid label="Start" disabled={!pick.length} style={{ marginTop: 18 }} onPress={() => router.setParams({ wat: pick.join(','), i: '0' })} />
      </Shell>
    );
  }

  const kind = kinds[idx];
  const linked = !!strava;
  const last = idx === kinds.length - 1;
  const nextKind = () => { if (last) close(); else { setIdx(idx + 1); setStep(0); } };
  const back = `/koppelen?wat=${kinds.join(',')}&i=${idx}&na=${encodeURIComponent(after)}`;
  const props = { cfg, setCfg, step, setStep, back, done: nextKind };

  return (
    <Shell title={TITLE[kind]} kicker={`${kinds.length > 1 ? `Koppeling ${idx + 1} van ${kinds.length} · ` : ''}${linked ? 'klaar' : 'stap voor stap'}`} onClose={close}>
      {linked ? (
        <Card style={{ marginTop: 12 }}>
          <Text style={s.big}>✓ Gekoppeld</Text>
          <Text style={s.muted}>Je loopjes komen nu vanzelf binnen: elke keer dat je de app opent (hoogstens om de 3 uur) haalt ze nieuwe runs op en vinkt ze je trainingen af.</Text>
          <Pill solid label={last ? 'Klaar' : `Volgende: ${TITLE[kinds[idx + 1]]}`} style={{ marginTop: 14 }} onPress={nextKind} />
        </Card>
      ) : <StravaSteps {...props} />}
      {!linked && <Text onPress={nextKind} accessibilityRole="button" style={s.skip}>{last ? 'Later doen' : `Sla over en ga naar ${TITLE[kinds[idx + 1]]}`}</Text>}
    </Shell>
  );
}

type StepProps = { cfg: IntegrationConfig | null; setCfg: (c: IntegrationConfig) => void; step: number; setStep: (n: number) => void; back: string; done: () => void };

/** Shared frame: progress dots, one block of instructions, Terug / Volgende. */
function Steps({ steps, step, setStep }: { steps: { title: string; body: React.ReactNode; next?: string | false }[]; step: number; setStep: (n: number) => void }) {
  const cur = steps[Math.min(step, steps.length - 1)];
  return (
    <View>
      <View style={s.dots}>{steps.map((_, k) => <View key={k} style={[s.dot, k <= step && { backgroundColor: colors.accent }]} />)}</View>
      <Text style={s.stepLabel}>Stap {step + 1} van {steps.length}</Text>
      <Heading size={30}>{cur.title}</Heading>
      <View style={{ marginTop: 4 }}>{cur.body}</View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
        {step > 0 && <Pill label="‹ Terug" style={{ flex: 1 }} onPress={() => setStep(step - 1)} />}
        {cur.next !== false && step < steps.length - 1 && <Pill solid label={cur.next ?? 'Gedaan, volgende ›'} style={{ flex: 2 }} onPress={() => setStep(step + 1)} />}
      </View>
    </View>
  );
}

function StravaSteps({ cfg, setCfg, step, setStep, back }: StepProps) {
  const links = useLinks();
  const [id, setId] = useState(cfg?.stravaClientId ?? '');
  const [secret, setSecret] = useState('');
  const [msg, setMsg] = useState('');
  const ready = cfg && stravaApi(cfg);
  const connect = async () => {
    if (!ready || id || secret) {
      const cid = id.replace(/\D/g, ''), sec = secret.replace(/[^0-9a-f]/gi, '');
      if (!cid || sec.length < 30) return setMsg('Plak zowel de Client ID (cijfers) als het Client Secret (40 tekens).');
      await patchConfig({ stravaClientId: cid, stravaSecret: sec });
      setCfg(await loadConfig());
    }
    const err = await links.strava(back);
    if (err) setMsg(err);
  };
  const final = {
    title: 'Koppel met Strava', next: false as const,
    body: <>
      {!ready || id || secret ? <>
        <Do>Op de Strava-pagina zie je nu “Client ID” en “Client Secret” (tik op “show”). Kopieer ze één voor één en plak ze hier.</Do>
        <PasteField label="Client ID" value={id} onChange={setId} placeholder="bv. 123456" />
        <PasteField label="Client Secret" value={secret} onChange={setSecret} placeholder="40 tekens" secret />
      </> : <Do>Alles staat klaar. Tik op de knop, log in bij Strava en tik op “Toestaan”.</Do>}
      <Pill solid label="Koppel met Strava" style={{ marginTop: 16 }} onPress={connect} />
      {msg ? <Text style={s.err}>{msg}</Text> : null}
      <Text style={s.muted}>Het Client Secret is geheim: het blijft alleen op dit toestel.</Text>
    </>,
  };
  if (ready && step === 0) return <Steps steps={[final]} step={0} setStep={setStep} />;
  return <Steps step={step} setStep={setStep} steps={[
    {
      title: 'Heb je Strava?', body: <>
        <Do>Strava is gratis. Je Garmin stuurt elke loop naar Strava en deze app haalt ze daar op.</Do>
        <Do>Nog geen account? Maak er eerst een, met de Strava-app of op de website.</Do>
        <OpenButton label="Maak een gratis Strava-account" url="https://www.strava.com/register" />
      </>, next: 'Ik heb Strava ›',
    },
    {
      title: 'Garmin naar Strava', body: <>
        <Do n={1}>Open de Garmin Connect-app op je telefoon.</Do>
        <Do n={2}>Tik op “Meer” (☰) › Instellingen › Verbonden apps.</Do>
        <Do n={3}>Kies Strava, tik op Verbinden en geef toestemming.</Do>
        <Text style={s.muted}>Al gedaan? Dan kan je gewoon verder.</Text>
      </>,
    },
    {
      title: 'Maak je Strava-sleutel', body: <>
        <Do n={1}>Open de Strava-pagina hieronder en log in.</Do>
        <OpenButton label="Open Strava › Mijn API-app" url="https://www.strava.com/settings/api" />
        <Do n={2}>Vul het formulier in. Tik op “Kopieer” en plak in het juiste vak:</Do>
        <CopyBox label="Application Name" value="Running Coach" />
        <CopyBox label="Category" value="Training" />
        <CopyBox label="Website" value={web ? appBase() : 'https://ambeir31.github.io/Running-App'} />
        <CopyBox label="Authorization Callback Domain" value={web ? window.location.hostname : 'ambeir31.github.io'} />
        <Do n={3}>Vink de voorwaarden aan en tik op “Create”. Vraagt Strava een logo? Kies eender welke foto, of dit logo:</Do>
        <OpenButton label="Download logo" url={`${web ? appBase() : ''}/icon-512.png`} />
      </>,
    },
    final,
  ]} />;
}

function Shell({ title, kicker, onClose, children }: { title: string; kicker: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Kicker>{kicker}</Kicker>
          <Text onPress={onClose} accessibilityRole="button" style={{ color: colors.text, fontWeight: '600', fontSize: 15, textDecorationLine: 'underline' }}>Sluiten</Text>
        </View>
        <Heading size={34}>{title}</Heading>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  lead: { color: colors.text, fontSize: 16, lineHeight: 22, marginTop: 6 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 19, marginTop: 8 },
  err: { color: colors.danger, fontWeight: '700', marginTop: 10, fontSize: 14 },
  ok: { color: colors.ok, fontWeight: '700', marginTop: 10, fontSize: 14 },
  big: { color: colors.ok, fontSize: 26, fontWeight: '900' },
  skip: { color: colors.muted, textAlign: 'center', marginTop: 22, fontWeight: '700', textDecorationLine: 'underline' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: colors.card, marginTop: 10, borderWidth: 2, borderColor: 'transparent' },
  choiceOn: { borderColor: colors.accent },
  choiceTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  check: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 6, marginTop: 14 },
  dot: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.cardAlt },
  stepLabel: { color: colors.muted, fontSize: 13, fontWeight: '500', marginTop: 12 },
});
