import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Text, TextInput, View } from 'react-native';
import { CoachAnswer, isEmptyAdjust, parseCoachText } from '@/domain/adjust';
import { Review } from '@/domain/review';
import { askClaude, claudeError } from '@/integrations/claude';
import { loadConfig } from '@/integrations/config';
import { planSummary } from '@/lib/planShare';
import { reviewPrompt } from '@/lib/reviewPrompt';
import { copyText, pasteText, shareText } from '@/routes/share';
import { usePlan } from '@/state/PlanContext';
import { Pill } from '@/ui/components';
import { More } from '@/ui/More';
import { colors } from '@/ui/theme';

/**
 * Let an AI check the plan and put its changes straight into the schema.
 * With an own Claude key: one tap. Without: copy the question, ask it in a chat, tap "Plak".
 */
export function CoachReview({ review }: { review: Review }) {
  const { goal, weeks, maxHr, weeklyKm, longestRunKm, coach, applyCoachAnswer, undoCoachAnswer } = usePlan();
  const [key, setKey] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [msg, setMsgRaw] = useState('');
  const [bad, setBad] = useState(false);
  const setMsg = (t: string, isBad = false) => { setMsgRaw(t); setBad(isBad); };
  const [asked, setAsked] = useState(false);
  const [manual, setManual] = useState(false);
  const [text, setText] = useState('');
  useEffect(() => { loadConfig().then((c) => setKey(c.claudeKey)); }, []);

  const apply = (a: CoachAnswer, dropped = 0) => {
    if (isEmptyAdjust(a.aanpassingen)) { applyCoachAnswer(a); setMsg('De AI vond geen aanpassingen nodig. Je schema blijft zoals het is.'); return; }
    const r = applyCoachAnswer(a);
    setMsg(`${r.lines.length} ${r.lines.length === 1 ? 'aanpassing' : 'aanpassingen'} verwerkt in je schema.${r.skipped.length || dropped ? ` ${r.skipped.length + dropped} niet toegepast (paste niet in het schema).` : ''}`);
    setAsked(false); setManual(false); setText('');
  };
  const oneTap = async () => {
    setBusy(true); setMsg('');
    try { apply(await askClaude(key!, planSummary(goal, weeks, review, maxHr, weeklyKm, longestRunKm))); }
    catch (e) { setMsg(claudeError(e), true); }
    finally { setBusy(false); }
  };
  const ask = () => {
    void copyText('Schema-controle', reviewPrompt(goal, weeks, review, maxHr, weeklyKm, longestRunKm));
    Linking.openURL('https://claude.ai/new');
    setAsked(true); setMsg('Gekopieerd. Plak in de chat, kopieer het antwoord en kom terug.');
  };
  const readBack = async (t?: string) => {
    const got = t ?? (await pasteText());
    if (!got) { setManual(true); setMsg('Plak het antwoord hieronder (lang drukken › Plak).', true); return; }
    const r = parseCoachText(got);
    if (!r.answer) { setManual(true); setMsg(r.error ?? '', true); return; }
    apply(r.answer, r.dropped);
  };

  return (
    <View style={{ marginTop: 14 }}>
      {busy ? (
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 12 }}>
          <ActivityIndicator color={colors.accent} />
          <Text style={{ color: colors.text, flex: 1 }}>De AI-coach bekijkt je schema… dit duurt ongeveer een minuut.</Text>
        </View>
      ) : key ? (
        <Pill solid label="Laat AI nakijken en pas aan" onPress={oneTap} />
      ) : (
        <>
          <Pill solid={!asked} label={asked ? 'Vraag opnieuw kopiëren' : '1. Laat AI nakijken'} onPress={ask} />
          {asked && <Pill solid label="2. Plak antwoord en pas aan" style={{ marginTop: 8 }} onPress={() => readBack()} />}
          {manual && <>
            <TextInput value={text} onChangeText={setText} multiline placeholder="Plak hier het volledige antwoord van de AI" placeholderTextColor={colors.muted}
              style={{ backgroundColor: colors.card, borderRadius: 14, padding: 12, minHeight: 110, color: colors.text, borderWidth: 1, borderColor: colors.line, marginTop: 8, textAlignVertical: 'top' }} />
            <Pill solid label="Pas toe" style={{ marginTop: 8 }} disabled={!text.trim()} onPress={() => readBack(text)} />
          </>}
          <Text onPress={() => router.push('/settings/ai')} style={{ color: colors.accentInk, fontWeight: '700', marginTop: 10 }}>Sneller: met één knop (eigen Claude-sleutel) ›</Text>
        </>
      )}
      {msg ? <Text style={{ color: bad ? colors.warn : colors.ok, fontWeight: '700', marginTop: 8 }}>{msg}</Text> : null}

      {coach && (coach.oordeel || coach.lines.length > 0) && (
        <View style={{ marginTop: 12, padding: 12, borderRadius: 14, backgroundColor: colors.cardAlt }}>
          <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 }}>Laatste AI-controle</Text>
          {coach.oordeel ? <Text style={{ color: colors.text, fontWeight: '700', marginTop: 4 }}>{coach.oordeel}</Text> : null}
          <More label={`Bekijk${coach.lines.length ? ` ${coach.lines.length} aanpassingen` : ' details'}`} style={{ marginTop: 6 }}>
            {coach.punten.map((p) => <Text key={p} style={{ color: colors.muted, marginTop: 4, lineHeight: 19 }}>• {p}</Text>)}
            {coach.lines.length > 0 && <Text style={{ color: colors.text, fontWeight: '800', marginTop: 10 }}>Aangepast in je schema</Text>}
            {coach.lines.map((l) => <Text key={l} style={{ color: colors.text, marginTop: 3 }}>✓ {l}</Text>)}
            {coach.skipped.map((l) => <Text key={l} style={{ color: colors.warn, marginTop: 3 }}>– {l} (niet gevonden)</Text>)}
          </More>
          {coach.undo && <Pill label="Ongedaan maken" style={{ marginTop: 10 }} onPress={() => { undoCoachAnswer(); setMsg('Aanpassingen teruggezet.'); }} />}
        </View>
      )}
      <Text onPress={() => shareText('Trainingsschema', planSummary(goal, weeks, review, maxHr, weeklyKm, longestRunKm))} accessibilityRole="button" style={{ color: colors.accentInk, fontWeight: '700', marginTop: 12 }}>Deel schema met coach / fysio ›</Text>
    </View>
  );
}
