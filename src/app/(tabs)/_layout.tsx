import { Tabs } from 'expo-router';
import { View } from 'react-native';
import { AutoSync } from '@/integrations/useSync';
import { ProfileButton } from '@/ui/ProfileButton';
import { SettingsButton } from '@/ui/SettingsButton';
import { TabIcon } from '@/ui/icons';
import { colors } from '@/ui/theme';

export default function TabsLayout() {
  return (
    <View style={{ flex: 1 }}>
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: '#8A978F',
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.line, height: 66, paddingBottom: 8, paddingTop: 6 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Vandaag', tabBarIcon: ({ color }) => <TabIcon name="today" color={String(color)} /> }} />
      <Tabs.Screen name="calendar" options={{ title: 'Kalender', tabBarIcon: ({ color }) => <TabIcon name="calendar" color={String(color)} /> }} />
      <Tabs.Screen name="week" options={{ title: 'Schema', tabBarIcon: ({ color }) => <TabIcon name="plan" color={String(color)} /> }} />
      <Tabs.Screen name="progress" options={{ title: 'Voortgang', tabBarIcon: ({ color }) => <TabIcon name="progress" color={String(color)} /> }} />
      <Tabs.Screen name="goal" options={{ title: 'Doel', tabBarIcon: ({ color }) => <TabIcon name="goal" color={String(color)} /> }} />
    </Tabs>
    <SettingsButton />
    <ProfileButton />
    <AutoSync />
    </View>
  );
}
