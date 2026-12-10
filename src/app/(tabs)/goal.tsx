import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fmtGoalTime, predictTimeMin, realisticTimeMin } from '@/domain/fitness';
import { daysUntil, prettyDate } from '@/lib/dates';
import { goalSummary, levelSummary } from '@/lib/goalSummary';
import { usePlan } from '@/state/PlanContext';
import { Card, Heading, Kicker, SettingRow } from '@/ui/components';
import { TabIcon } from '@/ui/icons';
import { colors } from '@/ui/theme';

/** Overview only: the hero plus one row per setting. Tapping a row opens its own screen. */
export default function GoalScreen() {
  const { goal, vdot, weeklyKm, longestRunKm, health, current, drift } = usePlan();
  const open = (section: string) => router.push(`/settings/${section}`);
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60 }} showsVerticalScrollIndicator={false}>
        <Kicker style={{ paddingRight: 104 }}>Jouw doel</Kicker>
        <Heading size={46}>Doel</Heading>

        <Card dark style={s.hero}>
          <Kicker color="rgba(255,255,255,0.75)">{goal.name}</Kicker>
          <Text style={s.bigDark}>{goal.kind === 'start' ? '30 min lopen' : goal.targetTimeMin ? fmtGoalTime(goal.targetTimeMin, goal.distanceKm) : goal.ambition === 'finish' ? 'Uitlopen' : 'Geen streeftijd'}</Text>
          <Text style={s.onDark}>{Math.round(goal.distanceKm * 10) / 10} km · {prettyDate(goal.raceDate)} · nog {Math.max(0, daysUntil(goal.raceDate))} dagen</Text>
          {goal.kind !== 'start' && (health.continuousMin ?? 60) >= 30 && <Text style={[s.onDark, { marginTop: 6 }]}>Berekend potentieel: {fmtGoalTime(realisticTimeMin(vdot, goal.distanceKm, weeklyKm, longestRunKm), goal.distanceKm)} (zuiver {fmtGoalTime(predictTimeMin(vdot, goal.distanceKm * 1000), goal.distanceKm)})</Text>}
        </Card>

        <SettingRow title="Doel aanpassen" value={goalSummary(goal)} onPress={() => open('doel')} />
        <SettingRow title="Niveau & voorspelling" value={levelSummary(current, drift)} onPress={() => open('niveau')} />
        <Pressable onPress={() => router.push('/instellingen')} accessibilityRole="button" style={{ marginTop: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TabIcon name="settings" color={colors.accent} size={18} />
          <Text style={{ color: colors.accent, fontWeight: '800', fontSize: 15 }}>Alle instellingen (loopdagen, agenda, koppelingen…)</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  hero: { marginTop: 14, marginBottom: 10, padding: 20, borderBottomWidth: 5, borderBottomColor: '#082A1E' },
  onDark: { color: 'rgba(255,255,255,0.85)', fontSize: 14 },
  bigDark: { color: '#fff', fontSize: 58, lineHeight: 62, fontFamily: 'BarlowCondensed_800ExtraBold_Italic', textTransform: 'uppercase' },
});
