import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Activity, assess } from '@/domain/activities';
import { fmtGoalTime } from '@/domain/fitness';
import { COMPLAINTS, focusFor } from '@/domain/health';
import { analyzeIntake, bmiOf, CONTINUOUS, defaultIntake, EXPERIENCE, Intake, intakeFromData, intakeToProfile, PARQ, SLEEP, SPORTS, stepProblem, STRESS } from '@/domain/intake';
import { STRENGTH_FOCUS, StrengthFocus } from '@/domain/strength';
import { GOAL_PRESETS } from '@/domain/types';
import { buildPlan } from '@/domain/planner';
import { prettyDate, todayIso, weekdayShort } from '@/lib/dates';
import { pickActivityFiles } from '@/lib/pickActivityFiles';
import { usePlan } from '@/state/PlanContext';
import { CreateAccountForm } from '@/ui/settings/AccountSection';
import { mergeActivities } from '@/state/profiles';
import { AssessmentCard } from '@/ui/settings/LevelSection';
import { Card, Chip, Heading, Kicker, Pill } from '@/ui/components';
import { DateField } from '@/ui/DateField';
import { colors } from '@/ui/theme';

const STEPS = [
  { id: 'you', title: 'Over jou' },
  { id: 'health', title: 'Gezondheid' },
  { id: 'running', title: 'Loopervaring' },
  { id: 'sport', title: 'Andere sport' },
  { id: 'goal', title: 'Jouw doel' },
  { id: 'plan', title: 'Planning' },
  { id: 'recovery', title: 'Herstel' },
  { id: 'links', title: 'Koppelingen' },
  { id: 'summary', title: 'Jouw schema' },
] as const;
const RACES = [{ label: '5 km', km: 5 }, { label: '10 km', km: 10 }, { label: 'Halve', km: 21.0975 }, { label: 'Marathon', km: 42.195 }];
const n = (t: string) => { const v = parseFloat(t.replace(',', '.')); return Number.isFinite(v) ? v : undefined; };
const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

/** Intake quiz: one topic per screen. The answers build the profile and the plan. */
export default function Welcome() {
  const { update, profiles, activeId, intake: saved, activities: savedActs, onboarded, deleteProfile, openPicker, account } = usePlan();
  const [stopAsk, setStopAsk] = useState(false);
  const today = todayIso();
  const [i, setI] = useState<Intake>(() => saved ?? defaultIntake());
  const [step, setStep] = useState(0);
  const [focusTouched, setFocusTouched] = useState(!!saved);
  const [txt, setTxt] = useState<Record<string, string>>(() => ({
    age: saved?.age ? String(saved.age) : '', height: saved?.heightCm ? String(saved.heightCm) : '', weight: saved?.weightKg ? String(saved.weightKg) : '',
    km: saved?.weeklyKm ? String(saved.weeklyKm) : '', long: saved?.longestKm ? String(saved.longestKm) : '', dist: String(saved?.distanceKm ?? 10),
    elev: saved?.elevationM ? String(saved.elevationM) : '', hr: saved?.maxHr ? String(saved.maxHr) : '',
  }));
  const [acts, setActs] = useState<Activity[]>(() => savedActs ?? []);
  const [wantGarmin, setWantGarmin] = useState(false);
  const [importMsg, setImportMsg] = useState('');
  const set = (p: Partial<Intake>) => setI((x) => ({ ...x, ...p }));
  const importGarmin = async () => {
    setImportMsg('');
    const r = await pickActivityFiles();
    if (r.cancelled) return;
    const merged = mergeActivities(acts, r.activities, today);
    const found = assess(merged, today, i.maxHr);
    if (!found) { setImportMsg(['Geen loopjes gevonden.', ...r.errors].join('\n')); return; }
    setActs(merged);
    const next = intakeFromData(i, found);
    setI(next);
    setTxt((x) => ({ ...x, km: String(next.weeklyKm), long: String(next.longestKm) }));
    setImportMsg([`${r.activities.length} loopjes ingelezen. Je antwoorden hieronder zijn ingevuld; pas aan waar nodig.`, ...r.errors].join('\n'));
  };
  const num = (key: string, field: keyof Intake) => (t: string) => { setTxt((x) => ({ ...x, [key]: t })); set({ [field]: n(t) } as Partial<Intake>); };
  const cur = STEPS[step];
  const problem = stepProblem(cur.id, i, today);
  const a = analyzeIntake(i, today);
  const who = profiles.length > 1 ? profiles.find((p) => p.id === activeId)?.name : undefined;

  const name = profiles.find((p) => p.id === activeId)?.name ?? 'dit profiel';
  /** Stop the intake: a profile that was never finished is removed again (unless it is the only one). */
  const cancel = () => {
    setStopAsk(false);
    if (onboarded) return router.canGoBack() ? router.back() : router.replace('/');
    if (profiles.length > 1) deleteProfile(activeId); else openPicker();
  };
  const next = () => { if (!problem) setStep((s) => Math.min(STEPS.length - 1, s + 1)); };
  const finish = () => {
    update({ ...intakeToProfile(i, today), activities: acts });
    router.replace(wantGarmin ? '/settings/koppelingen' : '/');
  };
  const setInjuries = (injuries: string[], injuryNow: string[]) => { set({ injuries, injuryNow }); if (!focusTouched) set({ focus: focusFor(injuryNow.length ? injuryNow : injuries) }); };

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <View style={s.top}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Kicker>{who ? `${who} · ` : ''}Stap {step + 1} van {STEPS.length}</Kicker>
          <Text onPress={() => setStopAsk(true)} accessibilityRole="button" style={{ color: colors.accentInk, fontWeight: '700', fontSize: 15 }}>Annuleren</Text>
        </View>
        <View style={s.progress}><View style={[s.progressFill, { width: `${((step + 1) / STEPS.length) * 100}%` }]} /></View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Heading size={42}>{cur.title}</Heading>

        {cur.id === 'you' && <>
          {!onboarded && !account && (
            <Card style={{ marginTop: 12 }}>
              <Text style={s.q}>Al een account?</Text>
              <Text style={s.muted}>Log in en je profiel, schema en logboek staan meteen hier.</Text>
              <Pill label="Inloggen" style={{ marginTop: 10 }} onPress={() => router.push('/inloggen')} />
            </Card>
          )}
          <Text style={s.muted}>Een paar vragen om een schema te maken dat bij jou past: wie je bent, wat je wil en hoe je er wil geraken. Met een account vind je alles terug op elk toestel.</Text>
          <Q label="Leeftijd"><TextInput value={txt.age} onChangeText={num('age', 'age')} keyboardType="number-pad" placeholder="bv. 34" placeholderTextColor={colors.muted} style={s.input} /></Q>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Q label="Lengte (cm, optioneel)"><TextInput value={txt.height} onChangeText={num('height', 'heightCm')} keyboardType="number-pad" placeholder="bv. 175" placeholderTextColor={colors.muted} style={s.input} /></Q></View>
            <View style={{ flex: 1 }}><Q label="Gewicht (kg, optioneel)"><TextInput value={txt.weight} onChangeText={num('weight', 'weightKg')} keyboardType="decimal-pad" placeholder="bv. 70" placeholderTextColor={colors.muted} style={s.input} /></Q></View>
          </View>
          <Text style={s.muted}>Lengte en gewicht dienen enkel om je opbouw veilig te houden: bij een BMI boven 30 is een tragere start verstandig (DANO-RUN-studie).{bmiOf(i) ? ` Jouw BMI: ${bmiOf(i)!.toFixed(1)}.` : ''}</Text>
        </>}

        {cur.id === 'health' && <>
          <Text style={s.muted}>De PAR-Q+, de internationale gezondheidscheck voor wie meer wil bewegen. Antwoord eerlijk: een “ja” betekent niet dat je niet mag lopen, wel dat je eerst even met je arts praat.</Text>
          {PARQ.map((q, k) => (
            <Card key={q} style={{ marginTop: 10 }}>
              <Text style={s.q}>{q}</Text>
              <View style={s.wrap}>
                <Pill label="Nee" active={!i.parq[k]} onPress={() => set({ parq: i.parq.map((v, j) => (j === k ? false : v)) })} style={s.small} />
                <Pill label="Ja" active={i.parq[k]} onPress={() => set({ parq: i.parq.map((v, j) => (j === k ? true : v)) })} style={s.small} />
              </View>
            </Card>
          ))}
          {a.parqYes && <Text style={[s.muted, { color: colors.warn }]}>Overleg eerst met je huisarts voor je start. Je schema wordt voorzichtig opgebouwd, maar vervangt geen medisch advies.</Text>}
          <Q label="Blessures in de voorbije 12 maanden">
            <View style={s.wrap}>{COMPLAINTS.map((c) => <Pill key={c.id} label={c.label} active={i.injuries.includes(c.id)} style={s.small} onPress={() => { const inj = toggle(i.injuries, c.id); setInjuries(inj, i.injuryNow.filter((x) => inj.includes(x))); }} />)}</View>
          </Q>
          {i.injuries.length > 0 && <Q label="Heb je daar nu nog last van?">
            <View style={s.wrap}>{COMPLAINTS.filter((c) => i.injuries.includes(c.id)).map((c) => <Pill key={c.id} label={c.label} active={i.injuryNow.includes(c.id)} style={s.small} onPress={() => setInjuries(i.injuries, toggle(i.injuryNow, c.id))} />)}</View>
          </Q>}
        </>}

        {cur.id === 'running' && <>
          <Card style={{ marginTop: 10 }}>
            <Text style={s.q}>Loop je met een Garmin?</Text>
            <Text style={s.muted}>Importeer je activiteiten, dan bepaalt de app je huidige niveau uit je echte loopjes. Op connect.garmin.com: Activiteiten › Alle activiteiten › Exporteer CSV (laatste 2 à 3 maanden). GPX- en FIT-bestanden werken ook.</Text>
            <Pill solid={!i.data} label={i.data ? 'Nog bestanden toevoegen' : 'Importeer Garmin-activiteiten'} style={{ marginTop: 10 }} onPress={importGarmin} />
            {importMsg ? <Text style={[s.muted, { color: colors.ok }]}>{importMsg}</Text> : null}
          </Card>
          {i.data && <AssessmentCard a={i.data} />}
          <Q label="Hoe lang loop je al?">
            <View style={s.wrap}>{EXPERIENCE.map((e) => <Pill key={e.id} label={e.label} active={i.experience === e.id} style={s.small} onPress={() => set({ experience: e.id })} />)}</View>
          </Q>
          <Q label="Hoe lang kan je nu aan één stuk lopen?">
            <View style={s.wrap}>{CONTINUOUS.map((c) => <Pill key={c.min} label={c.label} active={i.continuous === c.min} style={s.small} onPress={() => set({ continuous: c.min })} />)}</View>
          </Q>
          <Text style={s.muted}>{i.continuous < 30 ? 'Dan start je met Start to Run: afwisselend lopen en wandelen tot je 30 minuten aan één stuk loopt. Zo begint bijna elk goed schema voor nieuwe lopers.' : 'Mooi, dan bouwen we verder op wat je al doet.'}</Text>
          {i.continuous >= 30 && <>
            <Q label="Hoe vaak loop je nu per week?">
              <View style={s.wrap}>{[1, 2, 3, 4, 5, 6].map((k) => <Pill key={k} label={`${k}×`} active={i.sessions === k} style={s.small} onPress={() => set({ sessions: k })} />)}</View>
            </Q>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}><Q label="Km per week (laatste 4 wk)"><TextInput value={txt.km} onChangeText={num('km', 'weeklyKm')} keyboardType="decimal-pad" placeholder="bv. 20" placeholderTextColor={colors.muted} style={s.input} /></Q></View>
              <View style={{ flex: 1 }}><Q label="Langste loop (km)"><TextInput value={txt.long} onChangeText={num('long', 'longestKm')} keyboardType="decimal-pad" placeholder="bv. 8" placeholderTextColor={colors.muted} style={s.input} /></Q></View>
            </View>
            <Q label="Recente wedstrijd of test (optioneel)">
              <View style={s.wrap}>{RACES.map((r) => <Pill key={r.label} label={r.label} active={i.raceKm === r.km} style={s.small} onPress={() => set({ raceKm: i.raceKm === r.km ? undefined : r.km })} />)}</View>
              <TextInput value={i.raceTime ?? ''} onChangeText={(t) => set({ raceTime: t })} placeholder="Tijd, bv. 27:30 of 1:55:00" placeholderTextColor={colors.muted} style={s.input} />
            </Q>
            <Text style={s.muted}>Met een recent resultaat kloppen je tempo&apos;s beter. Zonder maakt de app een voorzichtige schatting.</Text>
          </>}
        </>}

        {cur.id === 'sport' && <>
          <Text style={s.muted}>Andere sporten geven je al een conditiebasis. Dat telt mee voor je tempo&apos;s.</Text>
          <Q label="Wat doe je nog?">
            <View style={s.wrap}>{SPORTS.map((x) => <Pill key={x.id} label={x.label} active={i.otherSport.includes(x.id)} style={s.small} onPress={() => set({ otherSport: toggle(i.otherSport, x.id), otherHours: i.otherSport.length === 0 && !i.otherHours ? 2 : i.otherHours })} />)}</View>
          </Q>
          {i.otherSport.length > 0 && <Q label="Hoeveel uur per week samen?">
            <View style={s.wrap}>{[1, 2, 3, 5, 8].map((h) => <Pill key={h} label={h === 8 ? '8+ u' : `${h} u`} active={i.otherHours === h} style={s.small} onPress={() => set({ otherHours: h })} />)}</View>
          </Q>}
        </>}

        {cur.id === 'goal' && <>
          <Q label="Wat wil je bereiken?">
            <View style={s.wrap}>{GOAL_PRESETS.map((p) => <Pill key={p.kind} label={p.label} active={i.goalKind === p.kind} style={s.small} onPress={() => { set({ goalKind: p.kind, distanceKm: p.km, ambition: p.kind === 'start' ? 'finish' : i.ambition, dateMode: p.kind === 'start' ? 'auto' : i.dateMode }); setTxt((x) => ({ ...x, dist: String(p.km) })); }} />)}</View>
          </Q>
          {(i.goalKind === 'custom' || i.goalKind === 'trail') && <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Q label="Afstand (km)"><TextInput value={txt.dist} onChangeText={num('dist', 'distanceKm')} keyboardType="decimal-pad" style={s.input} /></Q></View>
            {i.goalKind === 'trail' && <View style={{ flex: 1 }}><Q label="Hoogtemeters (D+)"><TextInput value={txt.elev} onChangeText={num('elev', 'elevationM')} keyboardType="number-pad" placeholder="bv. 500" placeholderTextColor={colors.muted} style={s.input} /></Q></View>}
          </View>}
          <Q label="Naam (optioneel)"><TextInput value={i.goalName ?? ''} onChangeText={(t) => set({ goalName: t })} placeholder={GOAL_PRESETS.find((p) => p.kind === i.goalKind)?.label} placeholderTextColor={colors.muted} style={s.input} /></Q>
          <Q label="Wanneer?">
            <View style={s.wrap}>
              <Pill label="Kies voor mij" active={i.dateMode === 'auto'} style={s.small} onPress={() => set({ dateMode: 'auto' })} />
              {i.goalKind !== 'start' && <Pill label="Ik heb een datum" active={i.dateMode === 'date'} style={s.small} onPress={() => set({ dateMode: 'date' })} />}
            </View>
            {i.dateMode === 'date' && <DateField value={i.date ?? ''} onChange={(d) => set({ date: d })} min={today} />}
          </Q>
          {i.goalKind !== 'start' && <Q label="Wat is je ambitie?">
            <View style={s.wrap}>
              <Pill label="Uitlopen" active={i.ambition === 'finish'} style={s.small} onPress={() => set({ ambition: 'finish' })} />
              <Pill label="Een bepaalde tijd" active={i.ambition === 'time'} style={s.small} onPress={() => set({ ambition: 'time' })} />
              <Pill label="Zo snel mogelijk" active={i.ambition === 'fast'} style={s.small} onPress={() => set({ ambition: 'fast' })} />
            </View>
            {i.ambition === 'time' && <TextInput value={i.targetTime ?? ''} onChangeText={(t) => set({ targetTime: t })} placeholder={i.distanceKm >= 15 ? 'u:mm, bv. 1:59' : 'mm:ss, bv. 55:00'} placeholderTextColor={colors.muted} style={s.input} />}
          </Q>}
        </>}

        {cur.id === 'plan' && <>
          <Q label="Hoeveel keer per week wil je lopen?">
            <View style={s.wrap}>{[2, 3, 4, 5, 6].map((k) => <Pill key={k} label={`${k}×`} active={i.runDays === k} style={s.small} onPress={() => set({ runDays: k })} />)}</View>
          </Q>
          {i.continuous < 30 && i.runDays > 3 && <Text style={s.muted}>Tijdens Start to Run loop je 3× per week (met rustdagen ertussen); daarna gebruikt het schema je {i.runDays} dagen.</Text>}
          <Q label="Op welke dagen kan je lopen?">
            <View style={s.wrap}>{[1, 2, 3, 4, 5, 6, 0].map((d) => <Pill key={d} label={weekdayShort(d)} active={i.weekdays.includes(d)} style={s.day} onPress={() => set({ weekdays: toggle(i.weekdays, d) })} />)}</View>
            <Text style={s.muted}>De lange loop valt op je laatste loopdag van de week.</Text>
          </Q>
          <Q label="Krachttraining">
            <View style={s.wrap}>{[0, 1, 2, 3].map((k) => <Pill key={k} label={k === 0 ? 'Geen' : `${k}× per week`} active={i.strengthPerWeek === k} style={s.small} onPress={() => set({ strengthPerWeek: k })} />)}</View>
          </Q>
          {i.strengthPerWeek > 0 && <Q label="Waarop wil je focussen?">
            <View style={s.wrap}>{STRENGTH_FOCUS.map((f) => <Pill key={f.id} label={f.label} active={i.focus.includes(f.id)} style={s.small} onPress={() => { setFocusTouched(true); set({ focus: toggle<StrengthFocus>(i.focus, f.id) }); }} />)}</View>
          </Q>}
        </>}

        {cur.id === 'recovery' && <>
          <Text style={s.muted}>Je lichaam wordt sterker in de rust. Wie weinig slaapt of veel stress heeft, bouwt beter iets trager op.</Text>
          <Q label="Hoeveel slaap je gemiddeld?"><View style={s.wrap}>{SLEEP.map((x) => <Pill key={x.id} label={x.label} active={i.sleep === x.id} style={s.small} onPress={() => set({ sleep: x.id })} />)}</View></Q>
          <Q label="Stress (werk, thuis)"><View style={s.wrap}>{STRESS.map((x) => <Pill key={x.id} label={x.label} active={i.stress === x.id} style={s.small} onPress={() => set({ stress: x.id })} />)}</View></Q>
          <Q label="Fysiek zwaar werk?"><View style={s.wrap}><Pill label="Nee" active={!i.physicalJob} style={s.small} onPress={() => set({ physicalJob: false })} /><Pill label="Ja" active={i.physicalJob} style={s.small} onPress={() => set({ physicalJob: true })} /></View></Q>
          <Q label="Loop je met een hartslagmeter of sporthorloge?">
            <View style={s.wrap}><Pill label="Ja" active={i.hrWatch} style={s.small} onPress={() => set({ hrWatch: true })} /><Pill label="Nee" active={!i.hrWatch} style={s.small} onPress={() => set({ hrWatch: false })} /></View>
            <Text style={s.muted}>{i.hrWatch ? 'Dan sturen we rustige lopen op hartslag.' : 'Geen probleem: je loopt op gevoel (praattempo, pittig, hard).'}</Text>
          </Q>
          {i.hrWatch && <Q label="Max. hartslag (optioneel, indien gemeten)"><TextInput value={txt.hr} onChangeText={num('hr', 'maxHr')} keyboardType="number-pad" placeholder={`schatting ${a.maxHr}`} placeholderTextColor={colors.muted} style={s.input} /></Q>}
        </>}

        {cur.id === 'links' && <>
          <Text style={s.muted}>Wil je je horloge koppelen? Dan komen je loopjes vanzelf binnen. Na “Bouw mijn schema” ga je meteen naar de koppeling. Overslaan mag: het kan later via ⚙ Instellingen.</Text>
          <Card style={{ marginTop: 10 }}>
            <Text style={s.q}>Je Garmin-horloge</Text>
            <Text style={s.muted}>Je loopjes komen vanzelf binnen (via Strava, of rechtstreeks via Garmin Connect).</Text>
            <View style={s.wrap}>
              <Pill label="Nee" active={!wantGarmin} style={s.small} onPress={() => setWantGarmin(false)} />
              <Pill label="Ja, koppel" active={wantGarmin} style={s.small} onPress={() => setWantGarmin(true)} />
            </View>
          </Card>
        </>}

        {cur.id === 'summary' && <>
          <Card dark style={{ marginTop: 12, padding: 20 }}>
            <Kicker color={colors.heroMuted}>Dit ben jij</Kicker>
            <Text style={s.big}>{a.levelLabel}</Text>
            <Text style={s.onDark}>{i.age ? `${i.age} jaar · ` : ''}{i.continuous < 30 ? `loopt nu ${CONTINUOUS.find((c) => c.min === i.continuous)?.label.toLowerCase()} aan één stuk` : `${i.weeklyKm} km per week · langste ${i.longestKm} km`}</Text>
            <Text style={[s.onDark, { marginTop: 10 }]}>Doel: {a.goal.name} · {prettyDate(a.goal.raceDate)}{a.goal.targetTimeMin ? ` · ${fmtGoalTime(a.goal.targetTimeMin, a.goal.distanceKm)}` : ''}</Text>
          </Card>
          <Kicker style={{ marginTop: 16 }}>Jouw traject · {a.track.segments.reduce((x, g) => x + g.weeks, 0)} weken</Kicker>
          {a.track.segments.map((g, k) => (
            <Card key={g.label} style={{ marginTop: 8 }}>
              <Text style={s.q}>{k + 1}. {g.label} · {g.weeks} {g.weeks === 1 ? 'week' : 'weken'}</Text>
              <Text style={s.muted}>{g.why}</Text>
            </Card>
          ))}
          {a.track.warnings.map((w) => <Text key={w} style={[s.muted, { color: colors.warn, marginTop: 8 }]}>{w}</Text>)}
          {a.careful && <Card style={{ marginTop: 10 }}><Text style={s.q}>Voorzichtige opbouw</Text><Text style={s.muted}>Door {a.reasons.join(', ')} stijgt je volume trager, blijft de piek lager en zijn er geen harde intervallen.</Text></Card>}
          {a.parqYes && <Text style={[s.muted, { color: colors.warn, marginTop: 8 }]}>Je beantwoordde een gezondheidsvraag met ja: praat eerst met je huisarts voor je start.</Text>}
          <Card style={{ marginTop: 10 }}>
            <Text style={s.q}>Start op jouw niveau</Text>
            <Text style={s.muted}>{startText(i, a, today)}</Text>
          </Card>
          <View style={[s.wrap, { marginTop: 10 }]}>
            {i.data ? <Chip label="Niveau uit je Garmin-loopjes" /> : null}
            {a.vdotEstimated ? <Chip label="Tempo's geschat" /> : <Chip label={i.raceTime ? "Tempo's uit je wedstrijd" : "Tempo's uit je loopjes"} />}
            {i.hrWatch ? <Chip label={`Max. hartslag ${a.maxHr}${a.maxHrEstimated ? ' (schatting)' : ''}`} /> : <Chip label="Sturen op gevoel" />}
          </View>
          {!account && (
            <Card style={{ marginTop: 14 }}>
              <Text style={s.q}>Bewaar je profiel online (aanbevolen)</Text>
              <Text style={s.muted}>Met een account log je op elk toestel in en vind je alles terug. Overslaan mag: later kan het via ⚙ Instellingen › Account.</Text>
              <CreateAccountForm intro={false} />
            </Card>
          )}
          {account && <Text style={[s.muted, { marginTop: 12 }]}>✓ Online bewaard als {account.user}.</Text>}
          <Pill solid label={wantGarmin ? 'Bouw mijn schema en koppel' : 'Bouw mijn schema'} style={{ marginTop: 16 }} onPress={finish} />
          <Text style={[s.muted, { marginTop: 12 }]}>Een schema volgens gangbare trainingsplannen, geen vervanging van een coach of arts. Je kan alles later aanpassen via ⚙ Instellingen.</Text>
        </>}

        {problem ? <Text style={[s.muted, { color: colors.danger, marginTop: 14 }]}>{problem}</Text> : null}
        {cur.id !== 'summary' && (
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
            {step > 0 ? <Pill label="‹ Terug" style={{ flex: 1 }} onPress={() => setStep(step - 1)} /> : <Pill label="Annuleren" style={{ flex: 1 }} onPress={() => setStopAsk(true)} />}
            <Pill solid label="Volgende ›" disabled={!!problem} style={{ flex: 2 }} onPress={next} />
          </View>
        )}
        {cur.id === 'summary' && <Pill label="‹ Terug" style={{ marginTop: 10 }} onPress={() => setStep(step - 1)} />}
        {stopAsk && (
          <Card style={{ marginTop: 14, borderColor: colors.danger, borderWidth: 2 }}>
            <Text style={s.q}>{onboarded ? 'Stoppen zonder je antwoorden op te slaan?' : profiles.length > 1 ? `Stoppen? Het profiel ‘${name}’ wordt niet aangemaakt.` : 'Stoppen en terug naar de profielen?'}</Text>
            <Pill solid label="Ja, stop" style={{ marginTop: 10 }} onPress={cancel} />
            <Pill label="Verder invullen" style={{ marginTop: 8 }} onPress={() => setStopAsk(false)} />
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/** How week 1 connects to what the person does now. */
function startText(i: Intake, a: ReturnType<typeof analyzeIntake>, today: string): string {
  const avail = { runDays: i.weekdays.length ? i.weekdays : [0, 1, 2, 3, 4, 5, 6], unavailable: [], maxRunDays: i.runDays, strengthPerWeek: 0 };
  const w1 = buildPlan(a.goal, a.fitness, avail, today)[0];
  if (!w1) return '';
  if (w1.phase === 'start') return `Je begint met afwisselend lopen en wandelen (${w1.sessions.filter((x) => x.type === 'runwalk').length}× per week), omdat je nu nog geen 30 minuten aan één stuk loopt.`;
  const km = Math.round(w1.sessions.reduce((t, x) => t + (x.type === 'strength' ? 0 : x.km), 0));
  const now = a.fitness.weeklyKm;
  return now > 0 ? `Week 1 heeft ${km} km; nu loop je ${now} km per week. Het volume stijgt daarna geleidelijk (hoogstens ±10 % per week).` : `Week 1 heeft ${km} km en stijgt daarna geleidelijk.`;
}

const Q = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <View style={{ marginTop: 14 }}><Text style={s.label}>{label}</Text>{children}</View>
);
const s = StyleSheet.create({
  top: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 4 },
  progress: { height: 6, borderRadius: 3, backgroundColor: colors.card, marginTop: 6, overflow: 'hidden' },
  progressFill: { height: 6, backgroundColor: colors.accent, borderRadius: 3 },
  muted: { color: colors.muted, fontSize: 14, marginTop: 6, lineHeight: 19 },
  q: { color: colors.text, fontSize: 15.5, fontWeight: '600', lineHeight: 21 },
  label: { color: colors.muted, fontSize: 13, fontWeight: '500', marginBottom: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 6 },
  small: { paddingHorizontal: 14, paddingVertical: 10 },
  day: { paddingHorizontal: 12, paddingVertical: 10, minWidth: 48 },
  input: { backgroundColor: colors.surface, borderRadius: 16, padding: 13, color: colors.text, fontSize: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, marginTop: 6 },
  big: { color: colors.onHero, fontSize: 40, lineHeight: 46, fontWeight: '300', letterSpacing: -1.2, marginTop: 6 },
  onDark: { color: colors.heroMuted, fontSize: 14, marginTop: 4 },
});
