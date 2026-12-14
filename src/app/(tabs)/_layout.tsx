import { Tabs } from 'expo-router';
import { View } from 'react-native';
import { AutoSync } from '@/integrations/useSync';
import { HeaderButtons } from '@/ui/HeaderButtons';
import { TabBar } from '@/ui/TabBar';
import { colors } from '@/ui/theme';

export default function TabsLayout() {
  return (
    <View style={{ flex: 1 }}>
      <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}>
        <Tabs.Screen name="index" options={{ title: 'Home' }} />
        <Tabs.Screen name="week" options={{ title: 'Kalender' }} />
        <Tabs.Screen name="kaart" options={{ title: 'Kaart' }} />
        <Tabs.Screen name="coach" options={{ title: 'Coach' }} />
        <Tabs.Screen name="progress" options={{ title: 'Voortgang' }} />
      </Tabs>
      <HeaderButtons />
      <AutoSync />
    </View>
  );
}
