import { StyleSheet, Text } from 'react-native';
import { colors } from '@/ui/theme';

export const num = (t: string) => { const n = parseFloat(t.replace(',', '.')); return Number.isFinite(n) ? n : 0; };
export const Label = ({ children }: { children: string }) => <Text style={st.label}>{children}</Text>;
export const st = StyleSheet.create({
  muted: { color: colors.muted, fontSize: 14, marginTop: 4, lineHeight: 19 },
  label: { color: colors.muted, fontSize: 13, fontWeight: '500', marginTop: 22, marginBottom: 2, paddingLeft: 4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 10 },
  input: { backgroundColor: colors.surface, borderRadius: 16, paddingVertical: 13, paddingHorizontal: 14, color: colors.text, fontSize: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  listRow: { marginTop: 8, paddingVertical: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  remove: { color: colors.danger, fontWeight: '600' },
  ok: { color: colors.ok, fontWeight: '600', marginTop: 8, fontSize: 14 },
  line: { color: colors.text, fontSize: 16, marginVertical: 3 },
});
