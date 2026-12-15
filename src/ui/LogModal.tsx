import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { RunLog, SessionType } from '@/domain/types';
import { EXTRA_TYPES, extraKey, extraType, retype } from '@/lib/extraRuns';
import { usePlan } from '@/state/PlanContext';
import { Heading, IconButton, Pill } from './components';
import { TabIcon } from './icons';
import { More } from './More';
import { colors } from './theme';

const num = (t: string) => { const n = parseFloat(t.replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const PARTS = ['Kuit', 'Scheen', 'Enkel', 'Knie', 'Heup', 'Rug', 'Voet'];
const FEEL = ['Heel licht', 'Licht', 'Licht', 'Matig', 'Matig', 'Pittig', 'Pittig', 'Zwaar', 'Zeer zwaar', 'Maximaal'];
const TIRED = ['Fris', 'Goed', 'Gewoon', 'Moe', 'Kapot'];

type Props = {
  visible: boolean; title: string; planned: { km: number; minutes: number }; existing?: RunLog; strength?: boolean;
  onSave: (l: RunLog) => void; onRemove?: () => void; onClose: () => void; dateIso: string; keyId: string;
  /** A training outside the plan: asks what kind it was and saves it as an extra log. */
  extra?: boolean;
};

/** One sheet after a training: what you did (pre-filled with the plan) and how it felt. One save. */
export function LogModal(props: Props) {
  return (
    <Modal visible={props.visible} transparent animationType="slide" onRequestClose={props.onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.wrap}>
        <Pressable style={StyleSheet.absoluteFill} onPress={props.onClose} accessibilityLabel="Sluiten" />
        {props.visible && <LogForm {...props} />}
      </KeyboardAvoidingView>
    </Modal>
  );
}

function LogForm({ title, planned, existing, strength: plannedStrength, onSave, onRemove, onClose, dateIso, keyId, extra }: Props) {
  const { feedback, addFeedback, removeLog } = usePlan();
  const [type, setType] = useState<SessionType>(existing && extra ? extraType(existing) : 'easy');
  const strength = extra ? type === 'strength' : plannedStrength;
  const blank = (n: number) => (n ? String(n) : '');
  const prev = feedback.find((f) => f.date === dateIso);
  const [km, setKm] = useState(existing ? String(existing.km) : blank(planned.km));
  const [min, setMin] = useState(existing ? String(existing.minutes) : blank(planned.minutes));
  const [hr, setHr] = useState(existing?.avgHr ? String(existing.avgHr) : '');
  const [rpe, setRpe] = useState(prev?.rpe ?? 5);
  const [fatigue, setFatigue] = useState(prev?.fatigue ?? 2);
  const [pain, setPain] = useState<string[]>(prev?.pain ?? []);
  const [note, setNote] = useState(prev?.note ?? '');
  const valid = num(min) > 0 && (strength || num(km) > 0);

  const save = () => {
    const key = extra ? (existing ? retype(existing.key, type) : extraKey(dateIso, type)) : keyId;
    onSave({ key, date: dateIso, km: strength ? 0 : num(km), minutes: num(min), avgHr: num(hr) || undefined, ...(existing?.src ? { src: existing.src } : {}) });
    if (existing && key !== existing.key) removeLog(existing.key);
    addFeedback({ date: dateIso, rpe, fatigue, pain, note });
    onClose();
  };

  return (
    <View style={s.sheet}>
      <View style={s.handle} />
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Heading size={26} light={extra && !existing ? 'Extra training,' : 'Goed gedaan,'}>{extra && !existing ? 'wat deed je?' : 'hoe ging het?'}</Heading>
            <Text style={s.sub}>{title}</Text>
          </View>
          <IconButton a11y="Sluiten" onPress={onClose}><TabIcon name="close" color={colors.text} size={18} /></IconButton>
        </View>

        {extra && (
          <View style={s.wrapRow} accessibilityLabel="Soort training">
            {EXTRA_TYPES.map((o) => <Pill key={o.type} label={o.label} active={type === o.type} onPress={() => setType(o.type)} style={s.chip} />)}
          </View>
        )}

        <View style={s.fields}>
          {!strength && <Field label="Km" value={km} onChange={setKm} placeholder="0" />}
          <Field label="Minuten" value={min} onChange={setMin} placeholder="0" />
          {!strength && <Field label="Gem. hartslag" value={hr} onChange={setHr} placeholder="—" />}
        </View>

        <Text style={s.label}>Inspanning <Text style={s.value}>· {rpe} {FEEL[rpe - 1].toLowerCase()}</Text></Text>
        <View style={s.scale}>
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <Pressable key={n} onPress={() => setRpe(n)} accessibilityRole="button" accessibilityLabel={`Inspanning ${n}`} accessibilityState={{ selected: rpe === n }}
              style={[s.dot, n <= rpe && { backgroundColor: colors.accentTint, borderColor: colors.accentSoft }, rpe === n && s.dotOn]}>
              <Text style={[s.dotTxt, rpe === n && { color: colors.onAccent }]}>{n}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={s.label}>Hoe voel je je nu?</Text>
        <View style={s.wrapRow}>
          {TIRED.map((t, i) => <Pill key={t} label={t} active={fatigue === i + 1} onPress={() => setFatigue(i + 1)} style={s.chip} />)}
        </View>

        <Text style={s.label}>Ergens pijn?</Text>
        <View style={s.wrapRow}>
          <Pill label="Nee" active={pain.length === 0} onPress={() => setPain([])} style={s.chip} />
          {PARTS.map((p) => <Pill key={p} label={p} active={pain.includes(p)} onPress={() => setPain((x) => (x.includes(p) ? x.filter((y) => y !== p) : [...x, p]))} style={s.chip} />)}
        </View>

        <More label={note ? 'Notitie' : 'Notitie toevoegen'} style={{ marginTop: 16 }}>
          <TextInput value={note} onChangeText={setNote} placeholder="Bv. warm weer, zware benen…" placeholderTextColor={colors.muted} multiline style={s.note} />
        </More>

        <Pill solid label={existing ? 'Bewaar wijzigingen' : 'Opslaan'} disabled={!valid} style={{ marginTop: 18 }} onPress={save} />
        {existing && onRemove && (
          <Pressable onPress={() => { onRemove(); onClose(); }} accessibilityRole="button" style={{ alignSelf: 'center', marginTop: 14 }}>
            <Text style={{ color: colors.danger, fontWeight: '600' }}>Log verwijderen</Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

const Field = ({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (t: string) => void; placeholder?: string }) => (
  <View style={s.field}>
    <Text style={s.fieldLabel}>{label}</Text>
    <TextInput value={value} onChangeText={onChange} keyboardType="decimal-pad" selectTextOnFocus placeholder={placeholder} style={s.input} placeholderTextColor={colors.muted} accessibilityLabel={label.replace('Gem.', 'Gemiddelde')} />
  </View>
);

const s = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  sheet: { backgroundColor: colors.raised, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 26, borderTopLeftRadius: 32, borderTopRightRadius: 32, width: '100%', maxWidth: 480, alignSelf: 'center', maxHeight: '92%' },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.cardAlt, marginBottom: 14 },
  sub: { color: colors.muted, fontSize: 14, marginTop: 4 },
  fields: { flexDirection: 'row', gap: 8, marginTop: 18 },
  field: { flex: 1, backgroundColor: colors.card, borderRadius: 20, paddingVertical: 10, paddingHorizontal: 14 },
  fieldLabel: { color: colors.muted, fontSize: 12, fontWeight: '500' },
  input: { color: colors.text, fontSize: 26, fontWeight: '300', letterSpacing: -0.8, paddingVertical: 2, outlineStyle: 'none' } as object,
  label: { color: colors.text, fontSize: 15, fontWeight: '600', marginTop: 20 },
  value: { color: colors.muted, fontWeight: '400' },
  scale: { flexDirection: 'row', gap: 4, marginTop: 10 },
  dot: { flex: 1, aspectRatio: 0.8, maxHeight: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, backgroundColor: colors.card },
  dotOn: { backgroundColor: colors.accent, borderColor: 'transparent' },
  dotTxt: { color: colors.text, fontSize: 13, fontWeight: '600' },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  chip: { paddingVertical: 9, paddingHorizontal: 14 },
  note: { backgroundColor: colors.card, borderRadius: 16, padding: 12, minHeight: 70, color: colors.text, fontSize: 15, textAlignVertical: 'top' },
});
