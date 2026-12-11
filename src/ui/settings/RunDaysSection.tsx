import { useState } from 'react';
import { Text, View } from 'react-native';
import { weekdayShort } from '@/lib/dates';
import { usePlan } from '@/state/PlanContext';
import { Card, Pill } from '@/ui/components';
import { DateField } from '@/ui/DateField';
import { colors } from '@/ui/theme';
import { Label, st } from './common';

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first

export function RunDaysSection() {
  const { avail, goal, update } = usePlan();
  const [from, setFrom] = useState(''); const [to, setTo] = useState('');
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
    <View>
      <Label>Hoe vaak per week?</Label>
      <View style={st.wrap}>{[2, 3, 4, 5].map((n) => <Pill key={n} label={`${n}× per week`} active={avail.maxRunDays === n} onPress={() => update({ avail: { ...avail, maxRunDays: n } })} />)}</View>
      {(avail.maxRunDays ?? 5) <= 2 && goal.distanceKm >= 21 ? <Text style={[st.muted, { color: colors.warn }]}>Met 2 loopdagen is {goal.name || 'dit doel'} erg ambitieus. Het schema blijft veilig, maar overweeg 3 of meer dagen.</Text> : null}
      <Label>Op welke dagen kan je lopen?</Label>
      <Text style={st.muted}>Het schema kiest er maximaal {avail.maxRunDays} van.</Text>
      <View style={st.wrap}>{ORDER.map((d) => <Pill key={d} label={weekdayShort(d)} active={avail.runDays.includes(d)} onPress={() => toggleDay(d)} style={{ paddingHorizontal: 14, paddingVertical: 10 }} />)}</View>

      <Label>Vrij of vakantie</Label>
      <Text style={st.muted}>Geen training in deze periodes (ook Kerst en Nieuwjaar).</Text>
      {avail.unavailable.map((r, i) => (
        <Card key={i} style={st.listRow}>
          <Text style={{ color: colors.text, flex: 1 }}>{r.from} → {r.to}</Text>
          <Text style={st.remove} onPress={() => update({ avail: { ...avail, unavailable: avail.unavailable.filter((_, j) => j !== i) } })}>Verwijder</Text>
        </Card>
      ))}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
        <View style={{ flex: 1 }}><DateField value={from} onChange={setFrom} /></View>
        <View style={{ flex: 1 }}><DateField value={to} onChange={setTo} min={from} /></View>
      </View>
      <Pill label="Periode toevoegen" style={{ marginTop: 10 }} onPress={addVacation} />
    </View>
  );
}
