import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fmtGoalTime, predictTimeMin, realisticTimeMin } from '@/domain/fitness';
import { daysUntil, prettyDate } from '@/lib/dates';
import { agendaSummary, linksSummary, dataSummary, goalSummary, healthSummary, intakeSummary, levelSummary, runDaysSummary, strengthSummary } from '@/lib/goalSummary';
import { usePlan } from '@/state/PlanContext';
import { Card, Heading, Kicker, SettingRow } from '@/ui/components';

/** Overview only: the hero plus one row per setting. Tapping a row opens its own screen. */
export default function GoalScreen() {
  const { goal, avail, maxHr, vdot, weeklyKm, longestRunKm, health, profiles, activeId, intake, weeks, hrWatch, current, drift, agenda, fit, strava } = usePlan();
  const open = (section: string) => router.push(`/settings/${section}`);
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60 }} showsVerticalScrollIndicator={false}>
        <Kicker style={{ paddingRight: 52 }}>Jouw doel</Kicker>
        <Heading size={46}>Doel</Heading>

        <Card dark style={s.hero}>
          <Kicker color="rgba(255,255,255,0.75)">{goal.name}</Kicker>
          <Text style={s.bigDark}>{goal.kind === 'start' ? '30 min lopen' : goal.targetTimeMin ? fmtGoalTime(goal.targetTimeMin, goal.distanceKm) : goal.ambition === 'finish' ? 'Uitlopen' : 'Geen streeftijd'}</Text>
          <Text style={s.onDark}>{Math.round(goal.distanceKm * 10) / 10} km · {prettyDate(goal.raceDate)} · nog {Math.max(0, daysUntil(goal.raceDate))} dagen</Text>
          {goal.kind !== 'start' && (health.continuousMin ?? 60) >= 30 && <Text style={[s.onDark, { marginTop: 6 }]}>Berekend potentieel: {fmtGoalTime(realisticTimeMin(vdot, goal.distanceKm, weeklyKm, longestRunKm), goal.distanceKm)} (zuiver {fmtGoalTime(predictTimeMin(vdot, goal.distanceKm * 1000), goal.distanceKm)})</Text>}
        </Card>

        <SettingRow title="Mijn intake" value={intakeSummary(!!intake, weeks)} onPress={() => router.push('/welcome')} />

        <SettingRow title="Koppelingen" value={linksSummary(!!strava, !!agenda?.linked?.google, !!agenda?.linked?.outlook)} onPress={() => open('koppelingen')} />
        <SettingRow title="Niveau & Garmin" value={levelSummary(current, drift)} onPress={() => open('niveau')} />
        <SettingRow title="Doel" value={goalSummary(goal)} onPress={() => open('doel')} />
        <SettingRow title="Loopdagen" value={runDaysSummary(avail)} onPress={() => open('loopdagen')} />
        <SettingRow title="Agenda" value={agendaSummary(agenda, Object.values(fit.info).filter((x) => x.auto).length)} onPress={() => open('agenda')} />
        <SettingRow title="Krachttraining" value={strengthSummary(avail)} onPress={() => open('kracht')} />
        <SettingRow title="Gezondheid en niveau" value={healthSummary(health)} onPress={() => open('gezondheid')} />
        <SettingRow title="Mijn gegevens" value={dataSummary(hrWatch === false ? undefined : maxHr, weeklyKm, longestRunKm)} onPress={() => open('gegevens')} />
        <SettingRow title="Profiel" value={profiles.find((p) => p.id === activeId)?.name ?? ''} onPress={() => open('profiel')} />
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  hero: { marginTop: 14, marginBottom: 10, padding: 20, borderBottomWidth: 5, borderBottomColor: '#082A1E' },
  onDark: { color: 'rgba(255,255,255,0.85)', fontSize: 14 },
  bigDark: { color: '#fff', fontSize: 58, lineHeight: 62, fontFamily: 'BarlowCondensed_800ExtraBold_Italic', textTransform: 'uppercase' },
});
