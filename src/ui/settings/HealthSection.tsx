import { Text, View } from 'react-native';
import { carefulReasons, COMPLAINTS, isCareful, LEVELS } from '@/domain/health';
import { CONTINUOUS } from '@/domain/intake';
import { usePlan } from '@/state/PlanContext';
import { Pill } from '@/ui/components';
import { colors } from '@/ui/theme';
import { Label, st } from './common';

export function HealthSection() {
  const { health, update } = usePlan();
  return (
    <View>
      <Text style={st.muted}>Het schema past zich hieraan aan en wordt direct herberekend.</Text>
      <Label>Loopervaring</Label>
      <View style={st.wrap}>{LEVELS.map((l) => <Pill key={l.id} label={l.label} active={health.level === l.id} onPress={() => update({ health: { ...health, level: l.id } })} />)}</View>
      <Text style={st.muted}>{LEVELS.find((l) => l.id === health.level)?.hint}</Text>
      <Label>Aan één stuk lopen</Label>
      <View style={st.wrap}>{CONTINUOUS.map((c) => <Pill key={c.min} label={c.label} active={(health.continuousMin ?? 60) >= 30 ? c.min === 45 : health.continuousMin === c.min} style={{ paddingHorizontal: 12, paddingVertical: 8 }} onPress={() => update({ health: { ...health, continuousMin: c.min } })} />)}</View>
      {(health.continuousMin ?? 60) < 30 ? <Text style={st.muted}>Je schema start met Start to Run: lopen en wandelen tot 30 minuten aan één stuk.</Text> : null}
      <Label>Klachten</Label>
      <View style={st.wrap}>
        {COMPLAINTS.map((c) => <Pill key={c.id} label={c.label} active={health.complaints.includes(c.id)} style={{ paddingHorizontal: 12, paddingVertical: 8 }}
          onPress={() => update({ health: { ...health, complaints: health.complaints.includes(c.id) ? health.complaints.filter((x) => x !== c.id) : [...health.complaints, c.id] } })} />)}
      </View>
      <Label>Medische aandacht</Label>
      <Text style={st.muted}>Heeft een arts je ooit hart- of bloeddrukproblemen genoemd, of krijg je pijn op de borst of duizeligheid bij inspanning?</Text>
      <View style={st.wrap}>
        <Pill label="Nee" active={!health.medical} onPress={() => update({ health: { ...health, medical: false } })} />
        <Pill label="Ja of onzeker" active={health.medical} onPress={() => update({ health: { ...health, medical: true } })} />
      </View>
      {health.medical ? <Text style={[st.muted, { color: colors.warn }]}>Overleg eerst met je huisarts. De app maakt het schema voorzichtig maar vervangt geen medisch advies.</Text> : null}
      {isCareful(health) ? <Text style={st.muted}>Voorzichtig schema door: {carefulReasons(health).join(', ')} (trager stijgend en lager maximaal volume, geen harde intervallen).</Text> : null}
    </View>
  );
}
