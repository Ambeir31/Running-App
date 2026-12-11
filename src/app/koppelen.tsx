import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { appBase, callbackUrl, IntegrationConfig, loadConfig, patchConfig, useBridge } from '@/integrations/config';
import { agendaLinks, useAgendaLinks } from '@/integrations/useSync';
import { cleanLink, isIcloud } from '@/lib/pickAgenda';
import { loadGis } from '@/integrations/google';
import { stravaApi } from '@/integrations/strava';
import { LINK_KINDS, LinkKind } from '@/integrations/linkKinds';
import { useLinks } from '@/integrations/useLinks';
import { usePlan } from '@/state/PlanContext';
import { Card, Heading, Kicker, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';
import { IphonePaste } from '@/ui/settings/IphoneAgenda';
import { CopyBox, Do, OpenButton, PasteField } from '@/ui/wizard/parts';

const TITLE: Record<LinkKind, string> = { strava: 'Garmin via Strava', iphone: 'iPhone-agenda', google: 'Google Agenda', outlook: 'Outlook-agenda', bestand: 'Andere agenda' };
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
  const { strava, agenda } = usePlan();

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
  const linked = kind === 'strava' ? !!strava : kind === 'iphone' ? (!!agenda?.linked?.iphone || agendaLinks(agenda).some(isIcloud)) && step === 0 : kind === 'google' ? !!agenda?.linked?.google : kind === 'outlook' ? !!agenda?.linked?.outlook : !!agenda?.events.some((e) => !e.src || e.src === 'file' || e.src === 'url');
  const last = idx === kinds.length - 1;
  const nextKind = () => { if (last) close(); else { setIdx(idx + 1); setStep(0); } };
  const back = `/koppelen?wat=${kinds.join(',')}&i=${idx}&na=${encodeURIComponent(after)}`;
  const props = { cfg, setCfg, step, setStep, back, done: nextKind };

  return (
    <Shell title={TITLE[kind]} kicker={`${kinds.length > 1 ? `Koppeling ${idx + 1} van ${kinds.length} · ` : ''}${linked ? 'klaar' : 'stap voor stap'}`} onClose={close}>
      {linked ? (
        <Card style={{ marginTop: 12 }}>
          <Text style={s.big}>✓ Gekoppeld</Text>
          <Text style={s.muted}>{kind === 'iphone' ? (agendaLinks(agenda).some(isIcloud) ? 'Je afspraken staan in de app en worden vanzelf bijgewerkt telkens je de app opent. Trainingen die botsen met je agenda worden automatisch verplaatst.' : 'Je afspraken staan in de app. Trainingen die botsen met je agenda worden automatisch verplaatst. Bijwerken: voer de opdracht opnieuw uit en tik in Instellingen › Agenda op “Werk iPhone-agenda bij”.') : kind === 'strava' ? 'Je loopjes komen nu vanzelf binnen: elke keer dat je de app opent (hoogstens om de 3 uur) haalt ze nieuwe runs op en vinkt ze je trainingen af.' : 'Je afspraken staan in de app. Trainingen die botsen met je agenda worden automatisch verplaatst.'}</Text>
          <Pill solid label={last ? 'Klaar' : `Volgende: ${TITLE[kinds[idx + 1]]}`} style={{ marginTop: 14 }} onPress={nextKind} />
          {kind === 'iphone' && <Pill label="Toon de stappen opnieuw" style={{ marginTop: 8 }} onPress={() => setStep(1)} />}
        </Card>
      ) : kind === 'strava' ? <StravaSteps {...props} />
        : kind === 'iphone' ? <IphoneSteps {...props} />
        : kind === 'google' ? <GoogleSteps {...props} />
        : kind === 'outlook' ? <OutlookSteps {...props} />
        : <FileSteps done={nextKind} />}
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

function GoogleSteps({ cfg, setCfg, step, setStep }: StepProps) {
  const links = useLinks();
  const [id, setId] = useState(cfg?.googleClientId ?? '');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (web) loadGis().catch(() => undefined); }, []);
  const ready = !!cfg?.googleClientId;
  const connect = async () => {
    setBusy(true); setMsg('');
    const clean = id.trim();
    if (clean && clean !== cfg?.googleClientId) {
      if (!/\.apps\.googleusercontent\.com$/.test(clean)) { setBusy(false); return setMsg('Dit lijkt geen Client ID. Die eindigt op .apps.googleusercontent.com.'); }
      await patchConfig({ googleClientId: clean }); setCfg(await loadConfig());
    }
    const r = await links.google(false);
    setBusy(false); setMsg(r.ok ? '' : r.msg);
  };
  const final = {
    title: 'Verbind je agenda', next: false as const,
    body: <>
      {!ready && <><Do>Plak de Client ID die Google net toonde.</Do>
        <PasteField label="Client ID" value={id} onChange={setId} placeholder="….apps.googleusercontent.com" /></>}
      <Do>Tik op de knop en kies je Google-account. Zie je “Google heeft deze app niet geverifieerd”? Tik op “Doorgaan”: het is je eigen app. Vink “agenda bekijken” aan.</Do>
      <Pill solid label={busy ? 'Bezig…' : 'Verbind met Google Agenda'} style={{ marginTop: 16 }} onPress={busy ? undefined : connect} />
      {msg ? <Text style={s.err}>{msg}</Text> : null}
    </>,
  };
  if (ready && step === 0) return <Steps steps={[final]} step={0} setStep={setStep} />;
  const origin = web ? window.location.origin : 'https://ambeir31.github.io';
  return <Steps step={step} setStep={setStep} steps={[
    {
      title: 'Eenmalig bij Google', body: <>
        <Do>Je maakt één keer een gratis sleutel bij Google, zodat deze app je agenda mag lezen (alleen lezen). Reken op een tiental minuten.</Do>
        <Do>Gebruik hetzelfde Google-account als je agenda. Op een computer gaat het makkelijker, maar op je telefoon lukt het ook.</Do>
      </>, next: 'Begin ›',
    },
    {
      title: 'Maak een project', body: <>
        <OpenButton label="Open Google Cloud › Nieuw project" url="https://console.cloud.google.com/projectcreate" />
        <Do n={1}>Geef het project deze naam en tik op “Create” (Maken):</Do>
        <CopyBox label="Projectnaam" value="Running Coach" />
        <Do n={2}>Wacht tot het project klaar is (een paar seconden).</Do>
      </>,
    },
    {
      title: 'Zet de agenda aan', body: <>
        <OpenButton label="Open Google Calendar API" url="https://console.cloud.google.com/apis/library/calendar-json.googleapis.com" />
        <Do n={1}>Kijk bovenaan of project “Running Coach” gekozen is.</Do>
        <Do n={2}>Tik op “Enable” (Inschakelen).</Do>
      </>,
    },
    {
      title: 'Toestemmingsscherm', body: <>
        <OpenButton label="Open toestemmingsscherm" url="https://console.cloud.google.com/auth/overview/create" />
        <Do n={1}>App name:</Do>
        <CopyBox label="App name" value="Running Coach" />
        <Do n={2}>User support email: kies je eigen e-mailadres. Volgende.</Do>
        <Do n={3}>Audience: kies “External”. Volgende.</Do>
        <Do n={4}>Contact: vul je eigen e-mailadres in, vink de voorwaarden aan en tik op “Create”.</Do>
      </>,
    },
    {
      title: 'Jezelf toelaten', body: <>
        <OpenButton label="Open Audience" url="https://console.cloud.google.com/auth/audience" />
        <Do n={1}>Scroll naar “Test users” en tik op “Add users”.</Do>
        <Do n={2}>Vul je eigen Gmail-adres in (en dat van wie de app nog gebruikt) en tik op “Save”.</Do>
      </>,
    },
    {
      title: 'Maak de sleutel', body: <>
        <OpenButton label="Open Clients › Create" url="https://console.cloud.google.com/auth/clients/create" />
        <Do n={1}>Application type: kies “Web application”.</Do>
        <CopyBox label="Name" value="Running Coach" />
        <Do n={2}>Bij “Authorized JavaScript origins” tik je op “Add URI” en plak je:</Do>
        <CopyBox label="URI" value={origin} />
        <Do n={3}>Tik op “Create”. Google toont nu een Client ID: tik op het kopieer-icoontje ernaast.</Do>
      </>,
    },
    final,
  ]} />;
}

function OutlookSteps({ cfg, setCfg, step, setStep, back }: StepProps) {
  const links = useLinks();
  const [id, setId] = useState(cfg?.msClientId ?? '');
  const [msg, setMsg] = useState('');
  const ready = !!cfg?.msClientId;
  const connect = async () => {
    const clean = id.trim().toLowerCase();
    if (clean && clean !== cfg?.msClientId) {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(clean)) return setMsg('Dit lijkt geen Application (client) ID. Die ziet eruit als 1a2b3c4d-….');
      await patchConfig({ msClientId: clean }); setCfg(await loadConfig());
    }
    const err = await links.outlook(back);
    if (err) setMsg(err);
  };
  const final = {
    title: 'Verbind je agenda', next: false as const,
    body: <>
      {!ready && <><Do>Op de overzichtspagina van je app staat “Application (client) ID”. Kopieer die en plak ze hier.</Do>
        <PasteField label="Application (client) ID" value={id} onChange={setId} placeholder="1a2b3c4d-…" /></>}
      <Do>Tik op de knop, log in met je Microsoft-account en tik op “Accepteren”.</Do>
      <Pill solid label="Verbind met Outlook" style={{ marginTop: 16 }} onPress={connect} />
      {msg ? <Text style={s.err}>{msg}</Text> : null}
    </>,
  };
  if (ready && step === 0) return <Steps steps={[final]} step={0} setStep={setStep} />;
  return <Steps step={step} setStep={setStep} steps={[
    {
      title: 'Eenmalig bij Microsoft', body: <>
        <Do>Je registreert één keer een gratis app bij Microsoft, zodat deze app je agenda mag lezen (alleen lezen). Reken op een tiental minuten.</Do>
        <Do>Werkt met een werk- of schoolaccount. Met een persoonlijk Outlook.com-account vraagt Microsoft soms eerst een gratis Azure-account.</Do>
        <Text style={s.muted}>Liever geen gedoe? Kies dan “Andere agenda”: Outlook kan je agenda ook als link delen.</Text>
      </>, next: 'Begin ›',
    },
    {
      title: 'Registreer de app', body: <>
        <OpenButton label="Open Microsoft Entra › App registrations" url="https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade" />
        <Do n={1}>Tik op “+ New registration”.</Do>
        <CopyBox label="Name" value="Running Coach" />
        <Do n={2}>Supported account types: kies “Accounts in any organizational directory and personal Microsoft accounts”.</Do>
        <Do n={3}>Redirect URI: kies platform “Single-page application (SPA)” en plak:</Do>
        <CopyBox label="Redirect URI" value={web ? callbackUrl() : 'https://ambeir31.github.io/Running-App/koppeling'} />
        <Do n={4}>Tik op “Register”.</Do>
      </>,
    },
    {
      title: 'Geef leestoegang', body: <>
        <Do n={1}>Kies links “API permissions” en tik op “Add a permission”.</Do>
        <Do n={2}>Kies “Microsoft Graph” › “Delegated permissions”.</Do>
        <Do n={3}>Zoek en vink aan:</Do>
        <CopyBox label="Toestemming" value="Calendars.Read" />
        <Do n={4}>Tik op “Add permissions”. Ga dan links naar “Overview”.</Do>
      </>,
    },
    final,
  ]} />;
}

const SHORTCUT_NAME = 'Agenda naar Running Coach';

/**
 * iPhone calendars: a web app cannot read them, but the built-in Shortcuts app can. The person builds a
 * small shortcut once (find events → one line per event → copy); the app reads that from the clipboard.
 */
function IphoneSteps(props: StepProps) {
  const bridge = useBridge();
  const [way, setWay] = useState<'link' | 'shortcut' | null>(null);
  const w = way ?? (bridge ? 'link' : 'shortcut');
  return <>
    {w === 'link' ? <IcloudLinkSteps {...props} /> : <ShortcutSteps {...props} />}
    {bridge ? <Text onPress={() => { setWay(w === 'link' ? 'shortcut' : 'link'); props.setStep(1); }} accessibilityRole="button" style={s.skip}>
      {w === 'link' ? 'Staat je agenda niet in iCloud (bv. werk)? Gebruik de app Opdrachten' : 'Terug naar de automatische iCloud-koppeling'}
    </Text> : null}
  </>;
}

/** Automatic: share an iCloud calendar as a link; the bridge reads it, the app refreshes it by itself. */
function IcloudLinkSteps({ step, setStep, done }: StepProps) {
  const sync = useAgendaLinks();
  const [link, setLink] = useState('');
  const [added, setAdded] = useState(0);
  const s1 = Math.max(0, step - 1);
  const add = async () => {
    const l = cleanLink(link);
    if (!isIcloud(l) && !/^https:\/\//.test(l)) return;
    if (await sync.run([...sync.links.filter((x) => cleanLink(x) !== l), l])) { setAdded(added + 1); setLink(''); }
  };
  return <Steps step={s1} setStep={(n) => setStep(n + 1)} steps={[
    {
      title: 'Deel je agenda als link', body: <>
        <Do>Je iPhone-agenda koppelen gaat automatisch: de app haalt je afspraken zelf op, telkens je ze opent. Je stelt dit één keer in per agenda (bv. Thuis, Werk).</Do>
        <Do n={1}>Open de app <Text style={{ fontWeight: '700' }}>Agenda</Text> op je iPhone en tik onderaan op <Text style={{ fontWeight: '700' }}>Agenda’s</Text>.</Do>
        <Do n={2}>Tik op <Text style={{ fontWeight: '700' }}>ⓘ</Text> naast de agenda die je wil koppelen.</Do>
        <Do n={3}>Zet <Text style={{ fontWeight: '700' }}>Openbare agenda</Text> aan (helemaal onderaan).</Do>
        <Do n={4}>Tik op <Text style={{ fontWeight: '700' }}>Deel link…</Text> en kies <Text style={{ fontWeight: '700' }}>Kopieer</Text>.</Do>
        <Text style={s.muted}>Zie je “Openbare agenda” niet? Dan is het geen iCloud-agenda (bv. werk of “Op mijn iPhone”): gebruik dan de app Opdrachten (link onderaan).</Text>
        <Text style={s.muted}>Openbaar betekent: wie de lange geheime link heeft, kan je afspraken zien. Deel hem met niemand anders. De app en de tussenserver bewaren niets.</Text>
      </>,
    },
    {
      title: 'Plak de link', next: false, body: <>
        <PasteField label="Agenda-link" value={link} onChange={setLink} placeholder="webcal://p…-caldav.icloud.com/published/…" />
        <Pill solid label={sync.busy ? 'Bezig…' : 'Koppel deze agenda'} disabled={!link.trim() || sync.busy} style={{ marginTop: 12 }} onPress={add} />
        {sync.msg && <Text style={sync.msg.ok ? s.ok : s.err}>{sync.msg.t}</Text>}
        {added > 0 && <>
          <Text style={s.muted}>Nog een agenda? Doe stap 1 opnieuw voor die agenda en plak de link hier.</Text>
          <Pill label="Klaar" style={{ marginTop: 10 }} onPress={done} />
        </>}
      </>,
    },
  ]} />;
}

function ShortcutSteps({ step, setStep, done }: StepProps) {
  const s1 = Math.max(0, step - 1); // step 1 is used to reopen the steps when already linked
  return <Steps step={s1} setStep={(n) => setStep(n + 1)} steps={[
    {
      title: 'Open Opdrachten', body: <>
        <Do>Een webapp mag je iPhone-agenda niet zelf lezen. De app <Text style={{ fontWeight: '700' }}>Opdrachten</Text> (Shortcuts) van Apple kan dat wel. Je maakt er één keer een kleine opdracht die je afspraken doorgeeft. Dat duurt ongeveer 3 minuten.</Do>
        <Do n={1}>Open de app Opdrachten op je iPhone. Vind je ze niet, installeer ze dan gratis.</Do>
        <OpenButton label="Opdrachten in de App Store" url="https://apps.apple.com/app/id915249334" />
        <Do n={2}>Tik rechtsboven op <Text style={{ fontWeight: '700' }}>+</Text> om een nieuwe opdracht te maken.</Do>
        <Do n={3}>Tik bovenaan op de naam en noem ze:</Do>
        <CopyBox label="Naam" value={SHORTCUT_NAME} />
      </>,
    },
    {
      title: 'Afspraken zoeken', body: <>
        <Do n={1}>Tik op het zoekveld onderaan (“Zoek naar taken”) en typ <Text style={{ fontWeight: '700' }}>agenda</Text>.</Do>
        <Do n={2}>Kies <Text style={{ fontWeight: '700' }}>Zoek agenda-activiteiten</Text> (in het Engels: Find Calendar Events).</Do>
        <Do n={3}>Tik op <Text style={{ fontWeight: '700' }}>Voeg filter toe</Text>. Zet het filter op: Begindatum · ligt in de volgende · <Text style={{ fontWeight: '700' }}>120 dagen</Text>.</Do>
        <Text style={s.muted}>Staat er al een filter op één agenda? Tik erop en kies alle agenda’s, of verwijder dat filter.</Text>
      </>,
    },
    {
      title: 'Eén regel per afspraak', body: <>
        <Do n={1}>Zoek <Text style={{ fontWeight: '700' }}>Herhaal met elk</Text> (Repeat with Each) en tik erop. Het komt onder de vorige taak.</Do>
        <Do n={2}>Zoek <Text style={{ fontWeight: '700' }}>Tekst</Text> (Text) en sleep het tussen “Herhaal met elk” en “Einde herhaling”.</Do>
        <Do n={3}>Tik in het tekstvak. Boven je toetsenbord staat <Text style={{ fontWeight: '700' }}>Herhaalitem</Text>: tik erop, tik dan op het blauwe woord en kies <Text style={{ fontWeight: '700' }}>Begindatum</Text>.</Do>
        <Do n={4}>Typ een spatie, een verticale streep en weer een spatie: <Text style={{ fontWeight: '700' }}> | </Text> (of kopieer hieronder en plak).</Do>
        <Do n={5}>Voeg opnieuw Herhaalitem toe en kies <Text style={{ fontWeight: '700' }}>Einddatum</Text>. Typ weer <Text style={{ fontWeight: '700' }}> | </Text></Do>
        <Do n={6}>Voeg nog eens Herhaalitem toe en kies <Text style={{ fontWeight: '700' }}>Titel</Text>.</Do>
        <Text style={s.muted}>Het tekstvak ziet er dan zo uit: Begindatum | Einddatum | Titel. De verticale streep vind je op het toetsenbord bij 123 › #+=. Het datumformaat mag je laten zoals het is.</Text>
        <CopyBox label="Scheidingsteken" value=" | " />
      </>,
    },
    {
      title: 'Naar het klembord', body: <>
        <Do n={1}>Zoek <Text style={{ fontWeight: '700' }}>Kopieer naar klembord</Text> (Copy to Clipboard) en zet het helemaal onderaan, onder “Einde herhaling”.</Do>
        <Do n={2}>Er moet <Text style={{ fontWeight: '700' }}>Herhaalresultaten</Text> in staan. Staat er iets anders, tik erop en kies Herhaalresultaten.</Do>
        <Do n={3}>Tik op <Text style={{ fontWeight: '700' }}>Gereed</Text>.</Do>
        <Text style={s.muted}>Je opdracht heeft nu 4 blokken: Zoek agenda-activiteiten · Herhaal met elk · Tekst · Einde herhaling · Kopieer naar klembord.</Text>
      </>,
    },
    {
      title: 'Uitvoeren en plakken', next: false, body: <>
        <Do n={1}>Tik in Opdrachten op je opdracht “{SHORTCUT_NAME}”. De eerste keer vraagt je iPhone toegang tot je agenda: kies <Text style={{ fontWeight: '700' }}>Sta toe</Text>.</Do>
        <Do n={2}>Kom terug naar deze app en tik op de knop. Verschijnt er een knopje “Plak”, tik daar dan op.</Do>
        <IphonePaste onDone={() => setTimeout(done, 1500)} />
        <Text style={s.muted}>Je afspraken blijven op dit toestel. De app bewaart enkel titel en uur.</Text>
        <Text style={s.muted}>Bijwerken: voer de opdracht opnieuw uit (bv. elke zondag) en tik in Instellingen › Agenda op “Werk iPhone-agenda bij”. Tip: zet de opdracht op je beginscherm via het deel-icoon › Zet op beginscherm.</Text>
      </>,
    },
  ]} />;
}

function FileSteps({ done }: { done: () => void }) {
  return (
    <Card style={{ marginTop: 12 }}>
      <Do n={1}>Outlook.com en de meeste agenda’s kunnen een agenda-link of een bestand (.ics) maken.</Do>
      <Do n={2}>Bij Agenda zie je per agenda-app waar je dat vindt. Kies daar een bestand of plak de link.</Do>
      <Pill solid label="Open Agenda" style={{ marginTop: 14 }} onPress={() => router.push('/settings/agenda')} />
      <Pill label="Klaar, volgende" style={{ marginTop: 8 }} onPress={done} />
    </Card>
  );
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
