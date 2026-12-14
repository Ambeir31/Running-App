import { Pressable, StyleSheet, Text, View } from 'react-native';
import { dayNum, weekDays } from '@/lib/calendar';
import { todayIso } from '@/lib/dates';
import { colors } from './theme';

const WD = ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'];
export type DayMark = 'none' | 'planned' | 'done' | 'race';

/** Seven tall day capsules. The chosen day is filled, today has a ring, a dot marks a training. */
export function WeekStrip({ anyDay, selected, onSelect, mark }: { anyDay: string; selected: string; onSelect: (d: string) => void; mark: (d: string) => DayMark }) {
  const today = todayIso();
  return (
    <View style={s.row} accessibilityRole="tablist">
      {weekDays(anyDay).map((d, i) => {
        const on = d === selected; const m = mark(d);
        return (
          <Pressable key={d} onPress={() => onSelect(d)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${WD[i]} ${dayNum(d)}`}
            style={({ pressed }) => [s.cap, d === today && !on && s.today, on && s.on, pressed && { opacity: 0.75 }]}>
            <Text style={[s.wd, on && { color: colors.bg, opacity: 0.8 }]}>{WD[i]}</Text>
            <View style={[s.num, on && { backgroundColor: colors.bg }]}>
              <Text style={[s.numTxt, on && { color: colors.text }]}>{dayNum(d)}</Text>
            </View>
            <View style={[s.mark, m === 'planned' && { backgroundColor: on ? colors.bg : colors.muted }, m === 'done' && { backgroundColor: colors.ok }, m === 'race' && { backgroundColor: colors.danger }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  cap: { flex: 1, maxWidth: 50, alignItems: 'center', paddingTop: 10, paddingBottom: 8, borderRadius: 999, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, gap: 6 },
  today: { borderColor: colors.accentInk, borderWidth: 1.5 },
  on: { backgroundColor: colors.text, borderColor: 'transparent' },
  wd: { color: colors.muted, fontSize: 12.5, fontWeight: '500' },
  num: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card },
  numTxt: { color: colors.text, fontSize: 14, fontWeight: '600' },
  mark: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'transparent' },
});
