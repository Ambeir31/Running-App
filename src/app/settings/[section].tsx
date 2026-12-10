import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Heading, Kicker } from '@/ui/components';
import { AgendaSection } from '@/ui/settings/AgendaSection';
import { AiSection } from '@/ui/settings/AiSection';
import { DataSection } from '@/ui/settings/DataSection';
import { GoalSection } from '@/ui/settings/GoalSection';
import { HealthSection } from '@/ui/settings/HealthSection';
import { LevelSection } from '@/ui/settings/LevelSection';
import { LinksSection } from '@/ui/settings/LinksSection';
import { ProfileSection } from '@/ui/settings/ProfileSection';
import { RunDaysSection } from '@/ui/settings/RunDaysSection';
import { StrengthSection } from '@/ui/settings/StrengthSection';
import { colors } from '@/ui/theme';

const SECTIONS: Record<string, { title: string; Body: () => React.JSX.Element }> = {
  doel: { title: 'Doel', Body: GoalSection },
  loopdagen: { title: 'Loopdagen', Body: RunDaysSection },
  agenda: { title: 'Agenda', Body: AgendaSection },
  kracht: { title: 'Krachttraining', Body: StrengthSection },
  gezondheid: { title: 'Gezondheid', Body: HealthSection },
  koppelingen: { title: 'Koppelingen', Body: LinksSection },
  ai: { title: 'AI-coach', Body: AiSection },
  niveau: { title: 'Niveau & Garmin', Body: LevelSection },
  gegevens: { title: 'Mijn gegevens', Body: DataSection },
  profiel: { title: 'Profiel', Body: ProfileSection },
};

/** One setting per screen: tap a row in Instellingen (or Doel), change it here, go back. */
export default function SettingsSection() {
  const { section } = useLocalSearchParams<{ section: string }>();
  const cfg = SECTIONS[section ?? ''];
  const back = () => (router.canGoBack() ? router.back() : router.replace('/instellingen'));
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Pressable onPress={back} accessibilityRole="button" accessibilityLabel="Terug" hitSlop={10}>
          <Text style={{ color: colors.accent, fontWeight: '700', fontSize: 16 }}>‹ Terug</Text>
        </Pressable>
        <Kicker style={{ marginTop: 14 }}>Instelling</Kicker>
        <Heading size={42}>{cfg?.title ?? 'Niet gevonden'}</Heading>
        {cfg ? <cfg.Body /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
