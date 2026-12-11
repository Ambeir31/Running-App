import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Agenda, blocks, dayCapacity, mergeSource, toIcs } from '@/domain/agenda';
import { addDays } from '@/lib/calendar';
import { TYPE_LABEL, amountText } from '@/lib/describe';
import { prettyDate, todayIso } from '@/lib/dates';
import { fetchAgendaUrl, pickAgendaFiles } from '@/lib/pickAgenda';
import { downloadText } from '@/routes/share';
import { usePlan } from '@/state/PlanContext';
import { Card, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';
import { Label, st } from './common';
import { IphonePaste } from './IphoneAgenda';

const FROMS = ['05:00', '06:00', '07:00', '08:00'];
const TOS = ['20:00', '21:30', '23:00'];

/** Import the person's own agenda; the plan then fits itself around the appointments. */
export function AgendaSection() {
  const { agenda, update, goal, fit, sessionsByDate } = usePlan();
  const today = todayIso();
  const [url, setUrl] = useState(agenda?.url ?? '');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const save = (events: Agenda['events'], source: 'file' | 'url', link?: string) => {
    const next = mergeSource(agenda, source, events, today);
    update({ agenda: { ...next, url: source === 'url' ? link : next.url } });
  };
  const fromFile = async () => {
    setBusy(true); setMsg('');
    try {
      const r = await pickAgendaFiles(today, goal.raceDate);
      if (r.cancelled) return;
      if (r.events.length) save(r.events, 'file');
      setMsg(r.error ?? `${r.events.length} afspraken ingelezen. Je schema houdt er nu rekening mee.`);
    } finally { setBusy(false); }
  };
  const fromUrl = async () => {
    setBusy(true); setMsg('');
    try {
      const r = await fetchAgendaUrl(url, today, goal.raceDate);
      if (r.events.length) save(r.events, 'url', url.trim());
      setMsg(r.error ?? `${r.events.length} afspraken opgehaald.`);
    } finally { setBusy(false); }
  };
  const setWindow = (w: Partial<Agenda['window']>) => agenda && update({ agenda: { ...agenda, window: { ...agenda.window, ...w } } });

  const stats = useMemo(() => {
    if (!agenda) return null;
    const days = Array.from({ length: 28 }, (_, i) => addDays(today, i));
    const full = days.filter((d) => dayCapacity(d, agenda) < 30).length;
    const info = Object.values(fit.info);
    return { full, moved: info.filter((i) => i.auto).length, short: info.filter((i) => i.short).length, none: info.filter((i) => i.noTime).length };
  }, [agenda, fit, today]);
  const allDay = (agenda?.events ?? []).filter((e) => e.allDay && e.end > today).slice(0, 30);

  const exportPlan = () => {
    const items = Object.values(sessionsByDate).flat()
      .filter((x) => x.type !== 'rest' && x.date >= today && x.date < addDays(today, 28))
      .map((x) => {
        const sl = x.fit?.slot ?? { from: 18 * 60, to: 18 * 60 + 60 };
        const title = `${x.type === 'strength' ? 'Krachttraining' : TYPE_LABEL[x.type]}${x.type === 'strength' ? '' : ` · ${x.fit?.short ? `${x.fit.short} min` : amountText(x)}`}`;
        return { date: x.date, from: sl.from, to: sl.to, title, note: x.note, uid: `${x.origDate}-${x.type}` };
      });
    const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    downloadText('trainingen.ics', toIcs(items, stamp), 'text/calendar').then(() => setMsg(`${items.length} trainingen van de komende 4 weken klaar om in je agenda te zetten.`));
  };

  return (
    <View>
      <Text style={st.muted}>Importeer je eigen agenda. De app zoekt elke week de momenten waarop je tijd hebt en verplaatst trainingen binnen dezelfde week als een dag vol zit. Twee zware trainingen komen nooit na elkaar, en de lange loop krijgt de dag met de meeste tijd. Je agenda blijft op dit toestel.</Text>

      {agenda && stats && (
        <Card style={{ marginTop: 12 }}>
          <Text style={[st.line, { fontWeight: '800' }]}>{agenda.events.length} afspraken · ingelezen {prettyDate(agenda.importedAt)}</Text>
          <Text style={st.line}>Komende 4 weken: {stats.full} {stats.full === 1 ? 'dag' : 'dagen'} zonder tijd om te trainen</Text>
          <Text style={st.line}>{stats.moved} {stats.moved === 1 ? 'training' : 'trainingen'} verplaatst{stats.short ? ` · ${stats.short} ingekort` : ''}{stats.none ? ` · ${stats.none} zonder tijd` : ''}</Text>
        </Card>
      )}

      <Label>iPhone-agenda</Label>
      <Card>
        <Text style={[st.line, { fontWeight: '800' }]}>{agenda?.linked?.iphone ? '✓ Gekoppeld via Opdrachten' : 'Alle agenda’s op je iPhone'}</Text>
        {!agenda?.linked?.iphone && <Text style={st.muted}>iCloud, werk, Google: alles wat in de Agenda-app van je iPhone staat. Eén keer instellen met de app Opdrachten (± 3 minuten).</Text>}
        {agenda?.linked?.iphone ? <IphonePaste onDone={() => setMsg('')} /> : <Pill solid label="Koppel mijn iPhone-agenda" style={{ marginTop: 10 }} onPress={() => router.push(`/koppelen?wat=iphone&na=${encodeURIComponent('/settings/agenda')}`)} />}
        {agenda?.linked?.iphone && <Text onPress={() => router.push(`/koppelen?wat=iphone&i=0&na=${encodeURIComponent('/settings/agenda')}`)} accessibilityRole="button" style={[st.muted, { textDecorationLine: 'underline', marginTop: 10 }]}>Hoe werkt het ook alweer?</Text>}
      </Card>

      <Label>Agenda importeren</Label>
      <Pill label={busy ? 'Bezig…' : agenda ? 'Nieuw bestand importeren' : 'Kies je agenda-bestand (.ics of .zip)'} onPress={busy ? () => {} : fromFile} />
      <Card style={{ marginTop: 10 }}>
        <Text style={[st.line, { fontWeight: '800' }]}>Zo exporteer je je agenda</Text>
        <Text style={st.line}>Google Agenda (computer): Instellingen ⚙ › Importeren en exporteren › Exporteren. Je krijgt een .zip: kies die hier.</Text>
        <Text style={st.line}>Outlook: Agenda › Delen of Publiceren, of open de agenda en kies Opslaan als (.ics).</Text>
        <Text style={st.line}>Apple Agenda (Mac): Archief › Exporteer › Exporteer.</Text>
      </Card>

      <Label>Of via een agendalink (iCal)</Label>
      <TextInput value={url} onChangeText={setUrl} placeholder="https://…/basic.ics of webcal://…" placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} style={st.input} />
      <Pill label={agenda?.source === 'url' ? 'Vernieuw van link' : 'Haal op van link'} disabled={!url.trim() || busy} style={{ marginTop: 8 }} onPress={fromUrl} />
      <Text style={st.muted}>Google: Instellingen van je agenda › Geheim adres in iCal-indeling. Niet elke agenda laat dit toe vanuit een browser; lukt het niet, gebruik dan het exportbestand.</Text>
      {msg ? <Text style={st.ok}>{msg}</Text> : null}

      {agenda && <>
        <Label>Wanneer kan je trainen?</Label>
        <Text style={st.muted}>Vroegst</Text>
        <View style={st.wrap}>{FROMS.map((t) => <Pill key={t} label={t} active={agenda.window.from === t} onPress={() => setWindow({ from: t })} style={{ paddingHorizontal: 12, paddingVertical: 8 }} />)}</View>
        <Text style={st.muted}>Laatst klaar om</Text>
        <View style={st.wrap}>{TOS.map((t) => <Pill key={t} label={t} active={agenda.window.to === t} onPress={() => setWindow({ to: t })} style={{ paddingHorizontal: 12, paddingVertical: 8 }} />)}</View>

        <Label>Liefst trainen</Label>
        <View style={st.wrap}>{(['ochtend', 'middag', 'avond'] as const).map((p) => <Pill key={p} label={p[0].toUpperCase() + p.slice(1)} active={(agenda.prefer ?? 'avond') === p} onPress={() => update({ agenda: { ...agenda, prefer: p } })} style={{ paddingHorizontal: 12, paddingVertical: 8 }} />)}</View>
        <Text style={st.muted}>Het voorgestelde uur valt zo dicht mogelijk bij je voorkeur, in een vrij moment.</Text>

        <Label>Schema aanpassen</Label>
        <View style={st.wrap}>
          <Pill label="Automatisch aanpassen" active={agenda.auto !== false} onPress={() => update({ agenda: { ...agenda, auto: true } })} style={{ paddingHorizontal: 12, paddingVertical: 8 }} />
          <Pill label="Alleen tonen" active={agenda.auto === false} onPress={() => update({ agenda: { ...agenda, auto: false } })} style={{ paddingHorizontal: 12, paddingVertical: 8 }} />
        </View>
        <Text style={st.muted}>{agenda.auto === false ? 'Je ziet je afspraken in de kalender, maar trainingen blijven waar ze gepland zijn.' : 'Trainingen op volle dagen schuiven naar een vrije dag in dezelfde week.'}</Text>

        {allDay.length > 0 && <>
          <Label>Afspraken van een hele dag</Label>
          <Text style={st.muted}>Kies welke je training tegenhouden (bv. een reis wel, een verjaardag niet).</Text>
          {allDay.map((e) => {
            const on = blocks(e, agenda);
            return (
              <View key={e.id} style={st.listRow}>
                <Text style={[st.line, { flex: 1 }]} numberOfLines={1}>{prettyDate(e.start)} · {e.title}</Text>
                <Pill label={on ? 'Geen training' : 'Training kan'} active={on} onPress={() => update({ agenda: { ...agenda, blockAllDay: { ...agenda.blockAllDay, [e.id]: !on } } })} style={{ paddingHorizontal: 10, paddingVertical: 6 }} />
              </View>
            );
          })}
        </>}

        <Label>In je eigen agenda zetten</Label>
        <Pill label="Download trainingen (.ics, komende 4 weken)" onPress={exportPlan} />
        <Text style={st.muted}>Open het bestand op je telefoon of computer: je agenda-app voegt de trainingen toe op het voorgestelde uur.</Text>

        <Pill label="Wis agenda" style={{ marginTop: 18 }} onPress={() => { update({ agenda: undefined }); setMsg('Agenda gewist: je schema staat terug zoals gepland.'); }} />
      </>}
    </View>
  );
}
