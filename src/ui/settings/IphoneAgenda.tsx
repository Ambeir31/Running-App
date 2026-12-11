import { useState } from 'react';
import { Platform, Text, TextInput, View } from 'react-native';
import { mergeSource } from '@/domain/agenda';
import { parseShortcutText } from '@/domain/iphoneAgenda';
import { addDays } from '@/lib/calendar';
import { prettyDate, todayIso } from '@/lib/dates';
import { pasteText } from '@/routes/share';
import { usePlan } from '@/state/PlanContext';
import { Pill } from '@/ui/components';
import { colors } from '@/ui/theme';
import { st } from './common';

/** Days since the iPhone agenda was last pasted (undefined when never). */
export const iphoneAge = (linked: string | undefined, today = todayIso()) =>
  linked ? Math.round((Date.parse(today) - Date.parse(linked)) / 86400000) : undefined;

/**
 * Takes what the "Agenda naar Running Coach" shortcut copied and puts it in the agenda.
 * The button reads the clipboard; when the browser does not allow that, a field to paste into appears.
 */
export function IphonePaste({ onDone, solid = true }: { onDone?: (n: number) => void; solid?: boolean }) {
  const { agenda, update, goal } = usePlan();
  const today = todayIso();
  const [manual, setManual] = useState(false);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);

  const readIn = (raw: string) => {
    const to = goal.raceDate > addDays(today, 120) ? goal.raceDate : addDays(today, 120);
    const events = parseShortcutText(raw, addDays(today, -7), to);
    if (!events.length) {
      setMsg({ ok: false, t: raw.trim() ? 'Op je klembord staat geen agenda van de opdracht. Voer de opdracht “Agenda naar Running Coach” eerst uit en probeer opnieuw.' : 'Je klembord is leeg. Voer eerst de opdracht “Agenda naar Running Coach” uit.' });
      return;
    }
    update({ agenda: mergeSource(agenda, 'iphone', events, today) });
    setMsg({ ok: true, t: `${events.length} afspraken van je iPhone ingelezen. Je schema houdt er nu rekening mee.` });
    setManual(false); setText('');
    onDone?.(events.length);
  };
  const paste = async () => {
    setMsg(null);
    const t = await pasteText();
    if (t === undefined) { setManual(true); return; } // not allowed: paste by hand
    readIn(t);
  };

  const age = iphoneAge(agenda?.linked?.iphone, today);
  return (
    <View>
      <Pill solid={solid} label={age === undefined ? 'Plak mijn iPhone-agenda' : 'Werk iPhone-agenda bij (plakken)'} onPress={paste} style={{ marginTop: 10 }} />
      {age !== undefined && !msg && <Text style={[st.muted, age > 7 && { color: colors.warnText }]}>Laatst bijgewerkt: {prettyDate(agenda!.linked!.iphone!)}{age > 7 ? ' · voer de opdracht opnieuw uit voor je nieuwste afspraken' : ''}</Text>}
      {(manual || Platform.OS !== 'web') && (
        <View style={{ marginTop: 10 }}>
          <Text style={st.muted}>Houd je vinger in het vak en kies “Plak”.</Text>
          <TextInput value={text} onChangeText={setText} multiline placeholder="Plak hier" placeholderTextColor={colors.muted}
            accessibilityLabel="Plak hier je iPhone-agenda" style={[st.input, { minHeight: 70, marginTop: 6 }]} />
          <Pill label="Lees in" disabled={!text.trim()} onPress={() => readIn(text)} style={{ marginTop: 8 }} />
        </View>
      )}
      {msg && <Text style={msg.ok ? st.ok : [st.ok, { color: colors.danger }]}>{msg.t}</Text>}
    </View>
  );
}
