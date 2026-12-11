import { Text, View } from 'react-native';
import { DEFAULT_FOCUS, STRENGTH_FOCUS } from '@/domain/strength';
import { usePlan } from '@/state/PlanContext';
import { Pill } from '@/ui/components';
import { Label, st } from './common';

export function StrengthSection() {
  const { avail, update } = usePlan();
  const n = avail.strengthPerWeek ?? 2;
  const cur = avail.strengthFocus ?? DEFAULT_FOCUS;
  return (
    <View>
      <Label>Hoe vaak per week?</Label>
      <View style={st.wrap}>{[0, 1, 2, 3].map((k) => <Pill key={k} label={k === 0 ? 'Geen' : `${k}× per week`} active={n === k} onPress={() => update({ avail: { ...avail, strengthPerWeek: k } })} />)}</View>
      {n > 0 ? (
        <>
          <Label>Waarop focus je?</Label>
          <View style={st.wrap}>
            {STRENGTH_FOCUS.map((f) => {
              const on = cur.includes(f.id);
              return <Pill key={f.id} label={f.label} active={on} style={{ paddingHorizontal: 12, paddingVertical: 8 }}
                onPress={() => { if (on && cur.length <= 1) return; update({ avail: { ...avail, strengthFocus: on ? cur.filter((x) => x !== f.id) : [...cur, f.id] } }); }} />;
            })}
          </View>
          <Text style={st.muted}>Alleen deze onderdelen komen in je schema. Beenwerk wordt overgeslagen vlak voor een lange of snelle loop.</Text>
        </>
      ) : <Text style={st.muted}>Er staan geen krachtsessies in je schema.</Text>}
    </View>
  );
}
