import { colors } from './theme';

/** Web: native date picker (works well on iOS Safari). */
export function DateField({ value, onChange, min }: { value: string; onChange: (v: string) => void; min?: string }) {
  return (
    <input
      type="date"
      value={value}
      min={min}
      onChange={(e) => onChange(e.target.value)}
      style={{ background: colors.card, borderRadius: 14, padding: 12, color: colors.text, fontSize: 16, border: `1px solid ${colors.line}`, fontFamily: 'inherit', width: '100%', boxSizing: 'border-box' }}
    />
  );
}
