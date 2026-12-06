import { BarlowCondensed_700Bold, useFonts } from '@expo-google-fonts/barlow-condensed';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { PlanProvider } from '@/state/PlanContext';
import { colors } from '@/ui/theme';

export default function RootLayout() {
  const [loaded] = useFonts({ BarlowCondensed_700Bold });
  if (!loaded) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  return (
    <PlanProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="training/[date]" options={{ presentation: 'card' }} />
        <Stack.Screen name="feedback" options={{ presentation: 'modal' }} />
      </Stack>
    </PlanProvider>
  );
}
