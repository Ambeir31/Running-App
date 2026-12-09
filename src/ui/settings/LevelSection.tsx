import { useState } from 'react';
import { Text, View } from 'react-native';
import { Assessment } from '@/domain/activities';
import { LEVELS } from '@/domain/health';
import { prettyDate, todayIso } from '@/lib/dates';
import { pickActivityFiles } from '@/lib/pickActivityFiles';
import { usePlan } from '@/state/PlanContext';
import { applyAssessment, mergeActivities } from '@/state/profiles';
import { Card, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';
import { Label, st } from './common';

const BASIS = { race: 'uit een wedstrijd of test (hoge hartslag)', hr: 'uit tempo en hartslag van je gewone loopjes', best: 'uit je snelste loop (zonder hartslag: eerder te laag)' };
export const levelLabel = (a: Assessment) => LEVELS.find((l) => l.id === a.level)?.label ?? '';

/** What the data shows, in a few lines. Shared by the intake and this screen. */
export function AssessmentCard({ a }: { a: Assessment }) {
  return (
    <Card style={{ marginTop: 8 }}>
      <Text style={[st.line, { fontWeight: '800' }]}>Niveau nu: {levelLabel(a)}</Text>
      <Text style={st.line}>{a.weeklyKm} km per week · {a.perWeek}× per week (laatste 4 weken)</Text>
      <Text style={st.line}>Langste loop: {a.longestKm} km · {a.longestMin} min (laatste 6 weken)</Text>
      {a.vdot ? <Text style={st.line}>Conditiescore (VDOT): {a.vdot.toFixed(1)}</Text> : null}
      {a.vdot && a.vdotBasis ? <Text style={st.muted}>Berekend {BASIS[a.vdotBasis]}.</Text> : null}
      {a.maxHrSeen ? <Text style={st.line}>Hoogste hartslag gemeten: {a.maxHrSeen} bpm</Text> : null}
      <Text style={st.muted}>{a.runs} loopjes in de laatste 8 weken · laatste op {a.last ? prettyDate(a.last) : '-'}{a.daysSinceLast > 28 ? ' · lange pauze: we starten rustiger' : ''}</Text>
    </Card>
  );
}

/** Garmin import + "how fit am I now" + bring the plan in line with it. */
export function LevelSection() {
  const plan = usePlan();
  const { current, drift, activities, update, weeklyKm, longestRunKm, vdot, health } = plan;
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const today = todayIso();

  const importFiles = async () => {
    setBusy(true); setMsg('');
    try {
      const r = await pickActivityFiles();
      if (r.cancelled) return;
      if (r.activities.length) update({ activities: mergeActivities(activities, r.activities, today) });
      setMsg([r.activities.length ? `${r.activities.length} loopjes ingelezen uit ${r.files} ${r.files === 1 ? 'bestand' : 'bestanden'}.` : 'Geen loopjes gevonden.', ...r.errors].join('\n'));
    } finally { setBusy(false); }
  };
  const apply = () => { if (current) { update(applyAssessment(plan, current, today)); setMsg('Je schema start opnieuw vanaf vandaag, op je huidige niveau.'); } };

  return (
    <View>
      <Text style={st.muted}>Je schema vertrekt van het niveau waarop je nu zit. Hoe beter de app je echte loopjes kent, hoe beter het schema aansluit. Je Garmin-gegevens tellen mee, net als de loopjes die je in de app als gedaan aanduidt.</Text>

      <Label>Waar je schema nu van uitgaat</Label>
      <Card>
        <Text style={st.line}>{LEVELS.find((l) => l.id === health.level)?.label} · {weeklyKm} km per week · langste loop {longestRunKm} km</Text>
        <Text style={st.line}>Conditiescore (VDOT): {vdot.toFixed(1)}</Text>
      </Card>

      <Label>Wat je loopjes tonen</Label>
      {current ? <AssessmentCard a={current} /> : <Text style={st.muted}>Nog geen loopjes. Importeer je Garmin-activiteiten hieronder, of duid trainingen aan als gedaan.</Text>}

      {current && drift.length > 0 && (
        <Card style={{ marginTop: 10, borderColor: colors.warn, borderWidth: 1 }}>
          <Text style={[st.line, { fontWeight: '800' }]}>Je schema sluit niet meer goed aan</Text>
          {drift.map((d) => <Text key={d} style={st.line}>• {d}</Text>)}
        </Card>
      )}
      {current && <Pill solid={drift.length > 0} label="Pas mijn schema aan mijn huidige niveau aan" style={{ marginTop: 12 }} onPress={apply} />}
      {current && <Text style={st.muted}>Het schema begint dan opnieuw vanaf vandaag, met je huidige weekvolume, langste loop en conditie. Je doel en datum blijven hetzelfde.</Text>}

      <Label>Garmin</Label>
      <Pill solid={!current} label={busy ? 'Bezig met inlezen…' : 'Importeer Garmin-activiteiten'} onPress={busy ? () => {} : importFiles} />
      {msg ? <Text style={st.ok}>{msg}</Text> : null}
      {activities?.length ? <Text style={st.muted}>{activities.length} geïmporteerde loopjes bewaard op dit toestel (laatste 12 maanden).</Text> : null}
      <Card style={{ marginTop: 12 }}>
        <Text style={[st.line, { fontWeight: '800' }]}>Zo haal je je loopjes uit Garmin</Text>
        <Text style={st.line}>1. Open connect.garmin.com in een browser (op je computer gaat het makkelijkst) en log in.</Text>
        <Text style={st.line}>2. Ga naar Activiteiten › Alle activiteiten. Kies eventueel het filter Hardlopen.</Text>
        <Text style={st.line}>3. Scrol naar beneden tot je de laatste 2 à 3 maanden ziet (de lijst laadt verder bij het scrollen).</Text>
        <Text style={st.line}>4. Klik rechtsboven op “Exporteer CSV” en kies dat bestand hier.</Text>
        <Text style={st.muted}>Ook losse activiteiten werken: open een activiteit › tandwiel › “Exporteer naar GPX” of “Exporteer origineel” (FIT, eerst uitpakken).</Text>
      </Card>
      <Text style={st.muted}>Een rechtstreekse, automatische koppeling met je Garmin-account kan deze app (nog) niet maken: Garmin geeft die toegang enkel aan goedgekeurde bedrijven met een eigen server. Daarom werkt het via een export. Je gegevens blijven op dit toestel.</Text>
      {activities?.length ? <Pill label="Wis geïmporteerde loopjes" style={{ marginTop: 12 }} onPress={() => { update({ activities: [] }); setMsg('Geïmporteerde loopjes gewist.'); }} /> : null}
    </View>
  );
}
