import { BarlowCondensed_700Bold, BarlowCondensed_800ExtraBold_Italic, useFonts } from '@expo-google-fonts/barlow-condensed';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform, View } from 'react-native';
import { PlanProvider } from '@/state/PlanContext';
import { colors } from '@/ui/theme';

export default function RootLayout() {
  const [loaded] = useFonts({ BarlowCondensed_700Bold, BarlowCondensed_800ExtraBold_Italic });
  if (!loaded) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  return (
    <PlanProvider>
      <StatusBar style="dark" />
      <View style={{ flex: 1, width: '100%', maxWidth: Platform.OS === 'web' ? 480 : undefined, alignSelf: 'center', backgroundColor: colors.bg }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="training/[date]" options={{ presentation: 'card' }} />
        <Stack.Screen name="feedback" options={{ presentation: 'modal' }} />
        <Stack.Screen name="route" />
      </Stack>
      </View>
    </PlanProvider>
  );
}
