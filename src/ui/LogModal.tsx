import { useState } from 'react';
import { Modal, StyleSheet, Text, TextInput, View } from 'react-native';
import { RunLog } from '@/domain/types';
import { Heading, Pill } from './components';
import { colors } from './theme';

const num = (t: string) => { const n = parseFloat(t.replace(',', '.')); return Number.isFinite(n) ? n : 0; };

type Props = {
  visible: boolean; title: string; planned: { km: number; minutes: number }; existing?: RunLog; strength?: boolean;
  onSave: (l: RunLog) => void; onRemove?: () => void; onClose: () => void; dateIso: string; keyId: string;
};

/** Small form to log a finished session (distance, time, optional average heart rate). */
export function LogModal(props: Props) {
  return (
    <Modal visible={props.visible} transparent animationType="slide" onRequestClose={props.onClose}>
      <View style={s.wrap}>{props.visible && <LogForm {...props} />}</View>
    </Modal>
  );
}

function LogForm({ title, planned, existing, strength, onSave, onRemove, onClose, dateIso, keyId }: Props) {
  const [km, setKm] = useState(String(existing?.km ?? planned.km));
  const [min, setMin] = useState(String(existing?.minutes ?? planned.minutes));
  const [hr, setHr] = useState(existing?.avgHr ? String(existing.avgHr) : '');
  const valid = num(min) > 0 && (strength || num(km) > 0);
  return (
    <View style={s.sheet}>
      <Heading size={30}>Training loggen</Heading>
      <Text style={s.sub}>{title}</Text>
      {!strength && <Field label="Afstand (km)" value={km} onChange={setKm} />}
      <Field label="Duur (minuten)" value={min} onChange={setMin} />
      {!strength && <Field label="Gemiddelde hartslag (optioneel)" value={hr} onChange={setHr} />}
      <Text style={s.hint}>Tip: neem de cijfers over van je Garmin. Automatisch importeren komt later.</Text>
      <Pill solid label="Opslaan" disabled={!valid} style={{ marginTop: 14 }} onPress={() => { onSave({ key: keyId, date: dateIso, km: strength ? 0 : num(km), minutes: num(min), avgHr: num(hr) || undefined }); onClose(); }} />
      {existing && onRemove && <Pill label="Log verwijderen" style={{ marginTop: 10 }} onPress={() => { onRemove(); onClose(); }} />}
      <Pill label="Annuleren" style={{ marginTop: 10 }} onPress={onClose} />
    </View>
  );
}

const Field = ({ label, value, onChange }: { label: string; value: string; onChange: (t: string) => void }) => (
  <View style={{ marginTop: 12 }}>
    <Text style={s.label}>{label}</Text>
    <TextInput value={value} onChangeText={onChange} keyboardType="decimal-pad" style={s.input} placeholderTextColor={colors.muted} />
  </View>
);

const s = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(8,42,30,0.45)' },
  sheet: { backgroundColor: colors.bg, padding: 20, paddingBottom: 28, borderTopLeftRadius: 28, borderTopRightRadius: 28, width: '100%', maxWidth: 480, alignSelf: 'center' },
  sub: { color: colors.muted, fontSize: 14, marginTop: 2 },
  label: { color: colors.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  input: { backgroundColor: colors.card, borderRadius: 14, padding: 13, color: colors.text, fontSize: 18, fontWeight: '700', marginTop: 5, borderWidth: 1, borderColor: colors.line },
  hint: { color: colors.muted, fontSize: 13, marginTop: 12 },
});
