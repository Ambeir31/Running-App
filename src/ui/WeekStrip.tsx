import { Pressable, StyleSheet, Text, View } from 'react-native';
import { dayNum, weekDays } from '@/lib/calendar';
import { todayIso } from '@/lib/dates';
import { colors } from './theme';

const WD = ['M', 'D', 'W', 'D', 'V', 'Z', 'Z'];
const WD_FULL = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'];
export type DayMark = 'none' | 'planned' | 'done' | 'race';

/** The week in one slim row: letter, day number (chosen day filled, today in the accent colour) and a dot for a training. */
export function WeekStrip({ anyDay, selected, onSelect, mark }: { anyDay: string; selected: string; onSelect: (d: string) => void; mark: (d: string) => DayMark }) {
  const today = todayIso();
  return (
    <View style={s.row} accessibilityRole="tablist">
      {weekDays(anyDay).map((d, i) => {
        const on = d === selected; const m = mark(d); const isToday = d === today;
        return (
          <Pressable key={d} onPress={() => onSelect(d)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${WD_FULL[i]} ${dayNum(d)}`}
            hitSlop={4} style={({ pressed }) => [s.day, pressed && { opacity: 0.6 }]}>
            <Text style={[s.wd, isToday && { color: colors.accentInk }]}>{WD[i]}</Text>
            <View style={[s.num, on && { backgroundColor: colors.text }]}>
              <Text style={[s.numTxt, isToday && !on && { color: colors.accentInk }, on && { color: colors.bg }]}>{dayNum(d)}</Text>
            </View>
            <View style={[s.mark, m === 'planned' && { backgroundColor: colors.muted }, m === 'done' && { backgroundColor: colors.ok }, m === 'race' && { backgroundColor: colors.danger }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { flex: 1, alignItems: 'center', gap: 3 },
  wd: { color: colors.muted, fontSize: 11, fontWeight: '500' },
  num: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  numTxt: { color: colors.text, fontSize: 14, fontWeight: '600' },
  mark: { width: 4, height: 4, borderRadius: 2, backgroundColor: 'transparent' },
});
