import { useMemo, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feasibility, fmtGoalTime, parseTime, predictTimeMin, realisticTimeMin } from '@/domain/fitness';
import { profileFor } from '@/domain/planner';
import { DEFAULT_FOCUS, STRENGTH_FOCUS } from '@/domain/strength';
import { Goal, GOAL_PRESETS, GoalKind, SideRace } from '@/domain/types';
import { daysUntil, todayIso, weekdayShort } from '@/lib/dates';
import { reviewPlan } from '@/domain/review';
import { reviewPrompt } from '@/lib/reviewPrompt';
import { copyText } from '@/routes/share';
import { usePlan } from '@/state/PlanContext';
import { Card, Chip, Heading, Kicker, Pill } from '@/ui/components';
import { ProfileCard } from '@/ui/ProfileCard';
import { DateField } from '@/ui/DateField';
import { colors } from '@/ui/theme';

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const FEAS = { safe: ['Ruim haalbaar', 'ok'], realistic: ['Realistisch', 'ok'], ambitious: ['Ambitieus', 'warn'], unrealistic: ['Zeer ambitieus', 'warn'] } as const;
const num = (t: string) => { const n = parseFloat(t.replace(',', '.')); return Number.isFinite(n) ? n : 0; };

/** Re-mounted per profile so the form always starts from that profile's own goal. */
export default function GoalScreen() {
  const { activeId } = usePlan();
  return <GoalInner key={activeId} />;
}

function GoalInner() {
  const { goal, avail, maxHr, vdot, weeklyKm, longestRunKm, update, setGoal, goalHistory, weeks, feedback } = usePlan();
  const [askReview, setAskReview] = useState(false);
  const [copied, setCopied] = useState('');
  const [kind, setKind] = useState<GoalKind>(goal.kind ?? (Math.abs(goal.distanceKm - 42.195) < 0.5 ? 'marathon' : 'custom'));
  const [name, setName] = useState(goal.name ?? '');
  const [km, setKm] = useState(String(Math.round(goal.distanceKm * 1000) / 1000));
  const [date, setDate] = useState(goal.raceDate);
  const [time, setTime] = useState(goal.targetTimeMin ? fmtGoalTime(goal.targetTimeMin, goal.distanceKm) : '');
  const [side, setSide] = useState<SideRace[]>(goal.sideRaces ?? []);
  const [sName, setSName] = useState(''); const [sDate, setSDate] = useState(''); const [sKm, setSKm] = useState('');
  const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [saved, setSaved] = useState('');
  const today = todayIso();

  const dist = num(km);
  const tMin = parseTime(time, dist);
  const real = useMemo(() => (dist > 0 ? realisticTimeMin(vdot, dist, weeklyKm, longestRunKm) : 0), [dist, vdot, weeklyKm, longestRunKm]);
  const feas = tMin && real ? FEAS[feasibility(tMin, real)] : undefined;
  const weeksAvail = Math.max(0, Math.floor(daysUntil(date, today) / 7));
  const need = dist > 0 ? profileFor(dist).minWeeks : 0;
  const problem = !dist || dist < 1 || dist > 120 ? 'Kies een afstand tussen 1 en 120 km.' : !date || date <= today ? 'Kies een wedstrijddatum in de toekomst.' : time && !tMin ? 'Streeftijd niet begrepen (bv. 3:45 of 3u45).' : '';

  const choose = (k: GoalKind) => {
    const p = GOAL_PRESETS.find((x) => x.kind === k)!;
    setKind(k); setTime(''); setKm(String(Math.round(p.km * 1000) / 1000));
    if (!name || name === goal.name || GOAL_PRESETS.some((x) => x.label === name)) setName(p.label);
  };
  const save = () => {
    if (problem) return;
    const next: Goal = { raceDate: date, distanceKm: dist, kind, name: name.trim() || GOAL_PRESETS.find((x) => x.kind === kind)!.label, targetTimeMin: tMin, sideRaces: side };
    const restart = date !== goal.raceDate || Math.abs(dist - goal.distanceKm) > 0.01 || kind !== goal.kind;
    if (restart) setGoal(next, true); else update({ goal: next });
    setAskReview(true); setCopied('');
    setSaved(restart ? 'Nieuw doel opgeslagen: je schema is opnieuw opgebouwd vanaf vandaag.' : 'Doel bijgewerkt.');
  };
  const addSide = () => {
    if (!sName.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(sDate) || !num(sKm)) return;
    setSide([...side, { date: sDate, name: sName.trim(), km: num(sKm), priority: 'B' }]); setSName(''); setSDate(''); setSKm('');
  };
  const toggleDay = (d: number) => {
    const has = avail.runDays.includes(d);
    if (has && avail.runDays.length <= 1) return;
    update({ avail: { ...avail, runDays: has ? avail.runDays.filter((x) => x !== d) : [...avail.runDays, d] } });
  };
  const addVacation = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || to < from) return;
    update({ avail: { ...avail, unavailable: [...avail.unavailable, { from, to }] } });
    setFrom(''); setTo('');
  };

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Kicker>Jouw doel</Kicker>
        <Heading size={46}>Doel</Heading>

        <Card dark style={s.hero}>
          <Kicker color="rgba(255,255,255,0.75)">{goal.name}</Kicker>
          <Text style={s.bigDark}>{goal.targetTimeMin ? fmtGoalTime(goal.targetTimeMin, goal.distanceKm) : 'Geen streeftijd'}</Text>
          <Text style={s.onDark}>{Math.round(goal.distanceKm * 10) / 10} km · {goal.raceDate} · nog {Math.max(0, daysUntil(goal.raceDate))} dagen</Text>
          <Text style={[s.onDark, { marginTop: 6 }]}>Berekend potentieel: {fmtGoalTime(realisticTimeMin(vdot, goal.distanceKm, weeklyKm, longestRunKm), goal.distanceKm)} (zuiver {fmtGoalTime(predictTimeMin(vdot, goal.distanceKm * 1000), goal.distanceKm)})</Text>
        </Card>

        <Heading size={28}>Doel aanpassen</Heading>
        <Text style={s.muted}>Kies wat je wil bereiken. Het schema wordt opnieuw opgebouwd rond dit doel.</Text>
        <View style={s.wrap}>
          {GOAL_PRESETS.map((p) => <Pill key={p.kind} label={p.label} active={kind === p.kind} onPress={() => choose(p.kind)} style={{ paddingHorizontal: 14, paddingVertical: 10 }} />)}
        </View>

        <Label>Naam</Label>
        <TextInput value={name} onChangeText={setName} placeholder="bv. Marathon Gent" placeholderTextColor={colors.muted} style={s.input} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Label>Afstand (km)</Label><TextInput value={km} onChangeText={setKm} keyboardType="decimal-pad" style={s.input} /></View>
          <View style={{ flex: 1.2 }}><Label>Wedstrijddatum</Label><DateField value={date} onChange={setDate} min={today} /></View>
        </View>
        <Label>Streeftijd (optioneel)</Label>
        <TextInput value={time} onChangeText={setTime} placeholder={dist >= 15 ? 'u:mm, bv. 3:45' : 'mm:ss, bv. 25:00'} placeholderTextColor={colors.muted} style={s.input} />
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
          {real > 0 && <Chip label={`Voorspeld nu ${fmtGoalTime(real, dist)}`} />}
          {feas && <Chip tone={feas[1]} label={feas[0]} />}
          {dist > 0 && date > today && <Chip tone={weeksAvail >= need ? 'light' : 'warn'} label={`${weeksAvail} weken (aanbevolen ≥ ${need})`} />}
        </View>

        <Label>Bijwedstrijden</Label>
        {side.map((r, i) => (
          <Card key={i} style={s.listRow}>
            <Text style={{ color: colors.text, flex: 1 }}>{r.name} · {r.km} km · {r.date}</Text>
            <Text style={s.remove} onPress={() => setSide(side.filter((_, j) => j !== i))}>Verwijder</Text>
          </Card>
        ))}
        <TextInput value={sName} onChangeText={setSName} placeholder="Naam bijwedstrijd" placeholderTextColor={colors.muted} style={[s.input, { marginTop: 8 }]} />
        <View style={{ marginTop: 8 }}><DateField value={sDate} onChange={setSDate} min={today} /></View>
        <TextInput value={sKm} onChangeText={setSKm} keyboardType="decimal-pad" placeholder="Afstand (km)" placeholderTextColor={colors.muted} style={[s.input, { marginTop: 8 }]} />
        <Pill label="Bijwedstrijd toevoegen" style={{ marginTop: 10 }} onPress={addSide} />

        {problem ? <Text style={[s.muted, { color: colors.danger, marginTop: 12 }]}>{problem}</Text> : null}
        <Pill solid label="Doel opslaan en schema bouwen" disabled={!!problem} style={{ marginTop: 14 }} onPress={save} />
        {saved ? <Text style={[s.muted, { color: colors.ok, fontWeight: '700' }]}>{saved}</Text> : null}
        {askReview && (
          <Card style={{ marginTop: 14, borderColor: colors.accent, borderWidth: 2 }}>
            <Kicker color={colors.accent}>Onafhankelijke controle</Kicker>
            <Text style={[s.muted, { color: colors.text }]}>Je schema is aangepast. Laat het nu door een onafhankelijke AI (of coach) nakijken: de vraag, mét je nieuwe schema, staat klaar.</Text>
            <Pill solid label="Kopieer vraag en open Claude" style={{ marginTop: 12 }} onPress={() => {
              const text = reviewPrompt(goal, weeks, reviewPlan({ weeks, goal, fitness: { weeklyKm, longestRunKm, vdot, maxHr }, feedback, today, maxRunDays: avail.maxRunDays }), maxHr, weeklyKm, longestRunKm);
              const copy = copyText('Schema-controle', text);
              Linking.openURL('https://claude.ai/new');
              copy.then((ok) => setCopied(ok ? 'Vraag gekopieerd: plak ze in Claude.' : 'Vraag gedeeld/gedownload: plak ze in Claude.'));
            }} />
            {copied ? <Text style={[s.muted, { color: colors.ok, fontWeight: '700' }]}>{copied}</Text> : null}
          </Card>
        )}
        {goalHistory.length > 0 && <Text style={s.muted}>Eerdere doelen: {goalHistory.map((g) => g.name).join(', ')}</Text>}

        <View style={{ marginTop: 26 }}><Heading size={28}>Loopdagen</Heading></View>
        <Text style={s.muted}>Tik de dagen aan waarop je kan lopen. Het schema kiest er maximaal {avail.maxRunDays}.</Text>
        <View style={s.wrap}>
          {ORDER.map((d) => <Pill key={d} label={weekdayShort(d)} active={avail.runDays.includes(d)} onPress={() => toggleDay(d)} style={{ paddingHorizontal: 14, paddingVertical: 10 }} />)}
        </View>
        <View style={s.wrap}>
          {[2, 3, 4, 5].map((n) => <Pill key={n} label={`${n}× per week`} active={avail.maxRunDays === n} onPress={() => update({ avail: { ...avail, maxRunDays: n } })} />)}
        </View>

        {(avail.maxRunDays ?? 5) <= 2 && goal.distanceKm >= 21 ? <Text style={[s.muted, { color: colors.warn }]}>Met 2 loopdagen is {goal.name || 'dit doel'} erg ambitieus. Het schema blijft veilig, maar overweeg 3 of meer dagen.</Text> : null}

        <View style={{ marginTop: 26 }}><Heading size={28}>Krachttraining</Heading></View>
        <Text style={s.muted}>Kies hoe vaak je krachttraining wil doen, of geen.</Text>
        <View style={s.wrap}>
          {[0, 1, 2, 3].map((n) => <Pill key={n} label={n === 0 ? 'Geen' : `${n}× per week`} active={(avail.strengthPerWeek ?? 2) === n} onPress={() => update({ avail: { ...avail, strengthPerWeek: n } })} />)}
        </View>
        {(avail.strengthPerWeek ?? 2) > 0 && <>
          <Label>Focus</Label>
          <View style={s.wrap}>
            {STRENGTH_FOCUS.map((f) => {
              const cur = avail.strengthFocus ?? DEFAULT_FOCUS;
              const on = cur.includes(f.id);
              return <Pill key={f.id} label={f.label} active={on} style={{ paddingHorizontal: 12, paddingVertical: 8 }}
                onPress={() => { if (on && cur.length <= 1) return; update({ avail: { ...avail, strengthFocus: on ? cur.filter((x) => x !== f.id) : [...cur, f.id] } }); }} />;
            })}
          </View>
        </>}

        <View style={{ marginTop: 26 }}><Heading size={28}>Vrij / vakantie</Heading></View>
        <Text style={s.muted}>Geen training in deze periodes (ook Kerst en Nieuwjaar).</Text>
        {avail.unavailable.map((r, i) => (
          <Card key={i} style={s.listRow}>
            <Text style={{ color: colors.text, flex: 1 }}>{r.from} → {r.to}</Text>
            <Text style={s.remove} onPress={() => update({ avail: { ...avail, unavailable: avail.unavailable.filter((_, j) => j !== i) } })}>Verwijder</Text>
          </Card>
        ))}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <View style={{ flex: 1 }}><DateField value={from} onChange={setFrom} /></View>
          <View style={{ flex: 1 }}><DateField value={to} onChange={setTo} min={from} /></View>
        </View>
        <Pill label="Periode toevoegen" style={{ marginTop: 10 }} onPress={addVacation} />

        <ProfileCard />
      </ScrollView>
    </SafeAreaView>
  );
}

const Label = ({ children }: { children: string }) => <Text style={s.label}>{children}</Text>;

const s = StyleSheet.create({
  hero: { marginTop: 14, marginBottom: 20, padding: 20, borderBottomWidth: 5, borderBottomColor: colors.accentDark },
  onDark: { color: 'rgba(255,255,255,0.85)', fontSize: 14 },
  bigDark: { color: '#fff', fontSize: 58, lineHeight: 62, fontFamily: 'BarlowCondensed_800ExtraBold_Italic', textTransform: 'uppercase' },
  muted: { color: colors.muted, fontSize: 14, marginTop: 4, lineHeight: 19 },
  label: { color: colors.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 14, marginBottom: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 10 },
  input: { backgroundColor: colors.card, borderRadius: 14, padding: 12, color: colors.text, fontSize: 16, borderWidth: 1, borderColor: colors.line },
  listRow: { marginTop: 8, paddingVertical: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  remove: { color: colors.danger, fontWeight: '700' },
  line: { color: colors.text, fontSize: 16, marginVertical: 3 },
});
