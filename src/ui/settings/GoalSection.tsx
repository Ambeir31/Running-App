import { useMemo, useState } from 'react';
import { Linking, Text, TextInput, View } from 'react-native';
import { feasibility, fmtGoalTime, parseTime, realisticTimeMin } from '@/domain/fitness';
import { planTrack, recommendedDate } from '@/domain/programs';
import { reviewPlan } from '@/domain/review';
import { Goal, GOAL_PRESETS, GoalKind, SideRace } from '@/domain/types';
import { daysUntil, todayIso } from '@/lib/dates';
import { reviewPrompt } from '@/lib/reviewPrompt';
import { copyText } from '@/routes/share';
import { usePlan } from '@/state/PlanContext';
import { Card, Chip, Kicker, Pill } from '@/ui/components';
import { DateField } from '@/ui/DateField';
import { colors } from '@/ui/theme';
import { Label, num, st } from './common';

const FEAS = { safe: ['Ruim haalbaar', 'ok'], realistic: ['Realistisch', 'ok'], ambitious: ['Ambitieus', 'warn'], unrealistic: ['Zeer ambitieus', 'warn'] } as const;

export function GoalSection() {
  const { goal, avail, maxHr, vdot, weeklyKm, longestRunKm, update, setGoal, weeks, feedback, fitness } = usePlan();
  const [askReview, setAskReview] = useState(false);
  const [copied, setCopied] = useState('');
  const [kind, setKind] = useState<GoalKind>(goal.kind ?? (Math.abs(goal.distanceKm - 42.195) < 0.5 ? 'marathon' : 'custom'));
  const [name, setName] = useState(goal.name ?? '');
  const [km, setKm] = useState(String(Math.round(goal.distanceKm * 1000) / 1000));
  const [date, setDate] = useState(goal.raceDate);
  const [time, setTime] = useState(goal.targetTimeMin ? fmtGoalTime(goal.targetTimeMin, goal.distanceKm) : '');
  const [elev, setElev] = useState(goal.elevationM ? String(goal.elevationM) : '');
  const [side, setSide] = useState<SideRace[]>(goal.sideRaces ?? []);
  const [sName, setSName] = useState(''); const [sDate, setSDate] = useState(''); const [sKm, setSKm] = useState('');
  const [saved, setSaved] = useState('');
  const today = todayIso();

  const dist = num(km);
  const tMin = parseTime(time, dist);
  const real = useMemo(() => (dist > 0 ? realisticTimeMin(vdot, dist, weeklyKm, longestRunKm) : 0), [dist, vdot, weeklyKm, longestRunKm]);
  const feas = tMin && real ? FEAS[feasibility(tMin, real)] : undefined;
  const weeksAvail = Math.max(0, Math.floor(daysUntil(date, today) / 7));
  const draft: Goal = { raceDate: date, distanceKm: dist, kind, name, elevationM: kind === 'trail' ? num(elev) : undefined, ambition: goal.ambition };
  const need = dist > 0 ? planTrack(draft, fitness, avail.maxRunDays ?? 5, 0).recommendedWeeks : 0;
  const problem = !dist || dist < 1 || dist > 120 ? 'Kies een afstand tussen 1 en 120 km.' : !date || date <= today ? 'Kies een wedstrijddatum in de toekomst.' : time && !tMin ? 'Streeftijd niet begrepen (bv. 3:45 of 3u45).' : '';

  const choose = (k: GoalKind) => {
    const p = GOAL_PRESETS.find((x) => x.kind === k)!;
    setKind(k); setTime(''); setKm(String(Math.round(p.km * 1000) / 1000));
    if (!name || name === goal.name || GOAL_PRESETS.some((x) => x.label === name)) setName(p.label);
  };
  const save = () => {
    if (problem) return;
    const next: Goal = { ...draft, name: name.trim() || GOAL_PRESETS.find((x) => x.kind === kind)!.label, targetTimeMin: tMin, sideRaces: side, ambition: tMin ? 'time' : goal.ambition === 'time' ? 'finish' : goal.ambition };
    const restart = date !== goal.raceDate || Math.abs(dist - goal.distanceKm) > 0.01 || kind !== goal.kind;
    if (restart) setGoal(next, true); else update({ goal: next });
    setAskReview(true); setCopied('');
    setSaved(restart ? 'Nieuw doel opgeslagen: je schema is opnieuw opgebouwd vanaf vandaag.' : 'Doel bijgewerkt.');
  };
  const addSide = () => {
    if (!sName.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(sDate) || !num(sKm)) return;
    setSide([...side, { date: sDate, name: sName.trim(), km: num(sKm), priority: 'B' }]); setSName(''); setSDate(''); setSKm('');
  };

  return (
    <View>
      <Text style={st.muted}>Kies wat je wil bereiken. Het schema wordt opnieuw opgebouwd rond dit doel.</Text>
      <View style={st.wrap}>
        {GOAL_PRESETS.map((p) => <Pill key={p.kind} label={p.label} active={kind === p.kind} onPress={() => choose(p.kind)} style={{ paddingHorizontal: 14, paddingVertical: 10 }} />)}
      </View>
      <Label>Naam</Label>
      <TextInput value={name} onChangeText={setName} placeholder="bv. Stadsloop" placeholderTextColor={colors.muted} style={st.input} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Label>Afstand (km)</Label><TextInput value={km} onChangeText={setKm} keyboardType="decimal-pad" style={st.input} /></View>
        <View style={{ flex: 1.2 }}><Label>Wedstrijddatum</Label><DateField value={date} onChange={setDate} min={today} /></View>
      </View>
      <Pill label={`Laat de app kiezen (${need} weken)`} style={{ marginTop: 10, alignSelf: 'flex-start', paddingVertical: 8 }} onPress={() => setDate(recommendedDate(today, need))} />
      {kind === 'trail' && <><Label>Hoogtemeters (D+)</Label><TextInput value={elev} onChangeText={setElev} keyboardType="number-pad" placeholder="bv. 600" placeholderTextColor={colors.muted} style={st.input} /></>}
      <Label>Streeftijd (optioneel)</Label>
      <TextInput value={time} onChangeText={setTime} placeholder={dist >= 15 ? 'u:mm, bv. 3:45' : 'mm:ss, bv. 25:00'} placeholderTextColor={colors.muted} style={st.input} />
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
        {real > 0 && <Chip label={`Voorspeld nu ${fmtGoalTime(real, dist)}`} />}
        {feas && <Chip tone={feas[1]} label={feas[0]} />}
        {dist > 0 && date > today && <Chip tone={weeksAvail >= need ? 'light' : 'warn'} label={`${weeksAvail} weken (aanbevolen ≥ ${need})`} />}
      </View>

      <Label>Bijwedstrijden</Label>
      {side.map((r, i) => (
        <Card key={i} style={st.listRow}>
          <Text style={{ color: colors.text, flex: 1 }}>{r.name} · {r.km} km · {r.date}</Text>
          <Text style={st.remove} onPress={() => setSide(side.filter((_, j) => j !== i))}>Verwijder</Text>
        </Card>
      ))}
      <TextInput value={sName} onChangeText={setSName} placeholder="Naam bijwedstrijd" placeholderTextColor={colors.muted} style={[st.input, { marginTop: 8 }]} />
      <View style={{ marginTop: 8 }}><DateField value={sDate} onChange={setSDate} min={today} /></View>
      <TextInput value={sKm} onChangeText={setSKm} keyboardType="decimal-pad" placeholder="Afstand (km)" placeholderTextColor={colors.muted} style={[st.input, { marginTop: 8 }]} />
      <Pill label="Bijwedstrijd toevoegen" style={{ marginTop: 10 }} onPress={addSide} />

      {problem ? <Text style={[st.muted, { color: colors.danger, marginTop: 12 }]}>{problem}</Text> : null}
      <Pill solid label="Doel opslaan en schema bouwen" disabled={!!problem} style={{ marginTop: 14 }} onPress={save} />
      {saved ? <Text style={st.ok}>{saved}</Text> : null}
      {askReview && (
        <Card style={{ marginTop: 14, borderColor: colors.accent, borderWidth: 2 }}>
          <Kicker color={colors.accent}>Onafhankelijke controle</Kicker>
          <Text style={[st.muted, { color: colors.text }]}>Je schema is aangepast. Laat het nu door een onafhankelijke AI (of coach) nakijken: de vraag, mét je nieuwe schema, staat klaar.</Text>
          <Pill solid label="Kopieer vraag en open Claude" style={{ marginTop: 12 }} onPress={() => {
            const text = reviewPrompt(goal, weeks, reviewPlan({ weeks, goal, fitness, feedback, today, maxRunDays: avail.maxRunDays }), maxHr, weeklyKm, longestRunKm);
            const copy = copyText('Schema-controle', text);
            Linking.openURL('https://claude.ai/new');
            copy.then((ok) => setCopied(ok ? 'Vraag gekopieerd: plak ze in Claude.' : 'Vraag gedeeld/gedownload: plak ze in Claude.'));
          }} />
          {copied ? <Text style={st.ok}>{copied}</Text> : null}
        </Card>
      )}
    </View>
  );
}
