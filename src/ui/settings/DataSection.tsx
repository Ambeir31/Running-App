import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { parseTime, vdotFromRace } from '@/domain/fitness';
import { hrZones } from '@/domain/hrzones';
import { usePlan } from '@/state/PlanContext';
import { Card, Pill } from '@/ui/components';
import { colors } from '@/ui/theme';
import { Label, num, st } from './common';

const RACES = [{ label: '5 km', km: 5 }, { label: '10 km', km: 10 }, { label: 'Halve', km: 21.0975 }, { label: 'Marathon', km: 42.195 }];

export function DataSection() {
  const { maxHr, weeklyKm, longestRunKm, vdot, update, hrWatch } = usePlan();
  const [hr, setHr] = useState(String(maxHr)); const [wk, setWk] = useState(String(weeklyKm)); const [lr, setLr] = useState(String(longestRunKm));
  const [rKm, setRKm] = useState<number | null>(null); const [rTime, setRTime] = useState('');
  const [msg, setMsg] = useState('');
  const zones = hrZones(maxHr);
  const save = () => {
    const raceMin = rKm && rTime ? parseTime(rTime, rKm) : undefined;
    if (rTime && (!rKm || !raceMin)) return setMsg('Wedstrijd niet begrepen: kies de afstand en een tijd zoals 25:30.');
    if (num(hr) < 120 || num(hr) > 230 || num(wk) < 0 || num(lr) < 0) return setMsg('Controleer hartslag (120–230), weekkilometers en langste loop.');
    update({ maxHr: Math.round(num(hr)), weeklyKm: num(wk), longestRunKm: num(lr), ...(raceMin && rKm ? { vdot: vdotFromRace(rKm * 1000, raceMin) } : {}) });
    setMsg('Opgeslagen: je schema is herberekend.'); setRTime('');
  };
  return (
    <View>
      <Card style={{ marginTop: 8 }}>
        <Text style={st.line}>Conditiescore (VDOT): {vdot.toFixed(1)}</Text>
        <Text style={st.line}>Rustig = zone 2: {zones.z2[0]}–{zones.z2[1]} bpm</Text>
      </Card>
      <Label>Hartslagmeter of sporthorloge</Label>
      <View style={st.wrap}>
        <Pill label="Ja, stuur op hartslag" active={hrWatch !== false} onPress={() => update({ hrWatch: true })} style={{ paddingHorizontal: 12, paddingVertical: 8 }} />
        <Pill label="Nee, op gevoel" active={hrWatch === false} onPress={() => update({ hrWatch: false })} style={{ paddingHorizontal: 12, paddingVertical: 8 }} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Label>Max. hartslag</Label><TextInput value={hr} onChangeText={setHr} keyboardType="number-pad" style={st.input} /></View>
        <View style={{ flex: 1 }}><Label>Km per week</Label><TextInput value={wk} onChangeText={setWk} keyboardType="decimal-pad" style={st.input} /></View>
        <View style={{ flex: 1 }}><Label>Langste loop</Label><TextInput value={lr} onChangeText={setLr} keyboardType="decimal-pad" style={st.input} /></View>
      </View>
      <Label>Nieuwe wedstrijd of proef (optioneel)</Label>
      <View style={st.wrap}>{RACES.map((r) => <Pill key={r.label} label={r.label} active={rKm === r.km} onPress={() => setRKm(rKm === r.km ? null : r.km)} style={{ paddingHorizontal: 12, paddingVertical: 8 }} />)}</View>
      <TextInput value={rTime} onChangeText={setRTime} placeholder="Tijd, bv. 25:30" placeholderTextColor={colors.muted} style={st.input} />
      <Pill solid label="Opslaan" style={{ marginTop: 14 }} onPress={save} />
      {msg ? <Text style={st.ok}>{msg}</Text> : null}
    </View>
  );
}
