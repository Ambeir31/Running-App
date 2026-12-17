import { useLocalSearchParams } from 'expo-router';
import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { AccountSection } from '@/ui/settings/AccountSection';
import { AppearanceSection } from '@/ui/settings/AppearanceSection';
import { AiSection } from '@/ui/settings/AiSection';
import { DataSection } from '@/ui/settings/DataSection';
import { GoalSection } from '@/ui/settings/GoalSection';
import { HealthSection } from '@/ui/settings/HealthSection';
import { LevelSection } from '@/ui/settings/LevelSection';
import { LinksSection } from '@/ui/settings/LinksSection';
import { ProfileSection } from '@/ui/settings/ProfileSection';
import { RunDaysSection } from '@/ui/settings/RunDaysSection';
import { StrengthSection } from '@/ui/settings/StrengthSection';

const SECTIONS: Record<string, { title: string; Body: () => React.JSX.Element }> = {
  doel: { title: 'Doel', Body: GoalSection },
  loopdagen: { title: 'Loopdagen', Body: RunDaysSection },
  kracht: { title: 'Krachttraining', Body: StrengthSection },
  gezondheid: { title: 'Gezondheid', Body: HealthSection },
  koppelingen: { title: 'Garmin Connect', Body: LinksSection },
  account: { title: 'Account', Body: AccountSection },
  ai: { title: 'AI-coach', Body: AiSection },
  niveau: { title: 'Niveau & Garmin', Body: LevelSection },
  gegevens: { title: 'Mijn gegevens', Body: DataSection },
  profiel: { title: 'Profiel', Body: ProfileSection },
  uiterlijk: { title: 'Uiterlijk', Body: AppearanceSection },
};

/** One setting per screen: tap a row in Instellingen, change it here, go back. */
export default function SettingsSection() {
  const { section } = useLocalSearchParams<{ section: string }>();
  const cfg = SECTIONS[section ?? ''];
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <ScreenHeader kicker="Instellingen" title={cfg?.title ?? 'Niet gevonden'} fallback="/instellingen" />
        {cfg ? <cfg.Body /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
