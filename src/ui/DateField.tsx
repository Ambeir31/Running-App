import { TextInput } from 'react-native';
import { colors } from './theme';

/** Native: plain text field in ISO format (yyyy-mm-dd). */
export function DateField({ value, onChange, min }: { value: string; onChange: (v: string) => void; min?: string }) {
  void min;
  return <TextInput value={value} onChangeText={onChange} placeholder="JJJJ-MM-DD" placeholderTextColor={colors.muted} autoCapitalize="none" style={{ backgroundColor: colors.card, borderRadius: 14, padding: 12, color: colors.text, fontSize: 16, borderWidth: 1, borderColor: colors.line }} />;
}
