import { StyleSheet, Text } from 'react-native';
import { colors } from '@/ui/theme';

export const num = (t: string) => { const n = parseFloat(t.replace(',', '.')); return Number.isFinite(n) ? n : 0; };
export const Label = ({ children }: { children: string }) => <Text style={st.label}>{children}</Text>;
export const st = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 14, marginTop: 4, lineHeight: 19 },
  label: { color: colors.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 14, marginBottom: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 10 },
  input: { backgroundColor: colors.card, borderRadius: 14, padding: 12, color: colors.text, fontSize: 16, borderWidth: 1, borderColor: colors.line },
  listRow: { marginTop: 8, paddingVertical: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  remove: { color: colors.danger, fontWeight: '700' },
  ok: { color: colors.ok, fontWeight: '700', marginTop: 8, fontSize: 14 },
  line: { color: colors.text, fontSize: 16, marginVertical: 3 },
});
