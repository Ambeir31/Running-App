import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { loadConfig } from '@/integrations/config';
import { agendaSummary, dataSummary, goalSummary, healthSummary, intakeSummary, levelSummary, linksSummary, runDaysSummary, strengthSummary } from '@/lib/goalSummary';
import { usePlan } from '@/state/PlanContext';
import { Heading, Kicker, SettingRow } from '@/ui/components';
import { Label } from '@/ui/settings/common';
import { colors } from '@/ui/theme';

/** Every setting in one list (opened with the gear on each tab). */
export default function Instellingen() {
  const { goal, avail, maxHr, weeklyKm, longestRunKm, health, profiles, activeId, intake, weeks, hrWatch, current, drift, agenda, fit, strava } = usePlan();
  const [ai, setAi] = useState(false);
  useEffect(() => { loadConfig().then((c) => setAi(!!c.claudeKey)); }, []);
  const open = (section: string) => router.push(`/settings/${section}`);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60 }} showsVerticalScrollIndicator={false}>
        <Pressable onPress={back} accessibilityRole="button" hitSlop={10}>
          <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 16 }}>‹ Terug</Text>
        </Pressable>
        <Kicker style={{ marginTop: 14 }}>Alles op één plek</Kicker>
        <Heading size={42}>Instellingen</Heading>

        <Label>Koppelingen</Label>
        <SettingRow title="Apps koppelen" value={linksSummary(!!strava, !!agenda?.linked?.google, !!agenda?.linked?.outlook)} onPress={() => open('koppelingen')} />
        <SettingRow title="AI-coach" value={ai ? 'Eén knop: nakijken en aanpassen' : 'Via kopiëren en plakken'} onPress={() => open('ai')} />

        <Label>Mijn schema</Label>
        <SettingRow title="Doel" value={goalSummary(goal)} onPress={() => open('doel')} />
        <SettingRow title="Loopdagen" value={runDaysSummary(avail)} onPress={() => open('loopdagen')} />
        <SettingRow title="Agenda" value={agendaSummary(agenda, Object.values(fit.info).filter((x) => x.auto).length)} onPress={() => open('agenda')} />
        <SettingRow title="Krachttraining" value={strengthSummary(avail)} onPress={() => open('kracht')} />

        <Label>Over mij</Label>
        <SettingRow title="Mijn intake" value={intakeSummary(!!intake, weeks)} onPress={() => router.push('/welcome')} />
        <SettingRow title="Niveau & Garmin" value={levelSummary(current, drift)} onPress={() => open('niveau')} />
        <SettingRow title="Gezondheid" value={healthSummary(health)} onPress={() => open('gezondheid')} />
        <SettingRow title="Mijn gegevens" value={dataSummary(hrWatch === false ? undefined : maxHr, weeklyKm, longestRunKm)} onPress={() => open('gegevens')} />

        <Label>Profiel</Label>
        <SettingRow title="Profiel" value={profiles.find((p) => p.id === activeId)?.name ?? ''} onPress={() => open('profiel')} />
      </ScrollView>
    </SafeAreaView>
  );
}
