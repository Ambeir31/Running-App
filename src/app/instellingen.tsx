import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { loadConfig } from '@/integrations/config';
import { dataSummary, goalSummary, healthSummary, intakeSummary, levelSummary, linksSummary, runDaysSummary, strengthSummary } from '@/lib/goalSummary';
import { usePlan } from '@/state/PlanContext';
import { IconName, TabIcon } from '@/ui/icons';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { Label } from '@/ui/settings/common';
import { SettingTile, TileGrid } from '@/ui/Tile';
import { ACCENTS, colors } from '@/ui/theme';

/** Every setting in one list (opened with the gear on each tab). */
export default function Instellingen() {
  const { goal, avail, maxHr, weeklyKm, longestRunKm, health, profiles, activeId, intake, weeks, hrWatch, current, drift, garmin, strava, intervals, appearance, account } = usePlan();
  const [ai, setAi] = useState(false);
  useEffect(() => { loadConfig().then((c) => setAi(!!c.claudeKey)); }, []);
  const open = (section: string) => router.push(`/settings/${section}`);
  const ic = (n: IconName) => <TabIcon name={n} color={colors.text} size={19} weight="600" />;
  const modeLabel = { auto: 'Volgt iPhone', light: 'Licht', dark: 'Donker' }[appearance?.mode ?? 'auto'];
  const accentName = ACCENTS.find((a) => a.id === appearance?.accent)?.name ?? ACCENTS[0].name;
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} showsVerticalScrollIndicator={false}>
        <ScreenHeader kicker="Alles op één plek" title="Instellingen" />

        <Label>Koppelingen</Label>
        <TileGrid>
          <SettingTile icon={ic('link')} title="Koppelingen" value={linksSummary(!!strava, !!garmin, !!intervals)} onPress={() => open('koppelingen')} />
          <SettingTile icon={ic('sparkle')} title="AI-coach" value={ai ? 'Eén knop: nakijken en aanpassen' : 'Via kopiëren en plakken'} onPress={() => open('ai')} />
        </TileGrid>

        <Label>Mijn schema</Label>
        <TileGrid>
          <SettingTile icon={ic('goal')} title="Doel" value={goalSummary(goal)} onPress={() => open('doel')} />
          <SettingTile icon={ic('calendar')} title="Loopdagen" value={runDaysSummary(avail)} onPress={() => open('loopdagen')} />
          <SettingTile icon={ic('pulse')} title="Krachttraining" value={strengthSummary(avail)} onPress={() => open('kracht')} />
        </TileGrid>

        <Label>Over mij</Label>
        <TileGrid>
          <SettingTile icon={ic('user')} title="Mijn intake" value={intakeSummary(!!intake, weeks)} onPress={() => router.push('/welcome')} />
          <SettingTile icon={ic('progress')} title="Niveau & Garmin" value={levelSummary(current, drift)} onPress={() => open('niveau')} />
          <SettingTile icon={ic('heart')} title="Gezondheid" value={healthSummary(health)} onPress={() => open('gezondheid')} />
          <SettingTile icon={ic('pulse')} title="Mijn gegevens" value={dataSummary(hrWatch === false ? undefined : maxHr, weeklyKm, longestRunKm)} onPress={() => open('gegevens')} />
        </TileGrid>

        <Label>Profiel</Label>
        <TileGrid>
          <SettingTile icon={ic(appearance?.mode === 'dark' ? 'moon' : 'sun')} title="Uiterlijk" value={`${modeLabel} · ${accentName}`} onPress={() => open('uiterlijk')} />
          <SettingTile icon={ic('user')} title="Account" value={account ? `Online bewaard · ${account.user}` : 'Maak er een: je gegevens op elk toestel'} onPress={() => open('account')} />
          <SettingTile icon={ic('user')} title="Profiel" value={profiles.find((p) => p.id === activeId)?.name ?? ''} onPress={() => open('profiel')} />
        </TileGrid>
      </ScrollView>
    </SafeAreaView>
  );
}
