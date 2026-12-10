import { BarlowCondensed_700Bold, BarlowCondensed_800ExtraBold_Italic, useFonts } from '@expo-google-fonts/barlow-condensed';
import { Redirect, Stack, useGlobalSearchParams, usePathname, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform, StyleSheet, View } from 'react-native';
import '@/integrations/config'; // reads the opening URL (OAuth answers) before the router changes it
import { PlanProvider, usePlan } from '@/state/PlanContext';
import { colors } from '@/ui/theme';

/** New people first fill in their own data; nothing of another profile is shown meanwhile. */
function Shell() {
  const { ready, onboarded, picked } = usePlan();
  const seg = useSegments();
  const path = usePathname();
  const params = useGlobalSearchParams();
  // Remember where a link pointed, so choosing a profile continues there instead of on Vandaag.
  const query = Object.entries(params).filter(([k]) => !path.includes(`/${String(params[k])}`)).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');
  const back = path !== '/' && seg[0] !== 'profiles' && seg[0] !== 'welcome' ? `?na=${encodeURIComponent(path + (query ? `?${query}` : ''))}` : '';
  return (
    <>
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="profiles" />
      <Stack.Screen name="welcome" />
      <Stack.Screen name="training/[date]" options={{ presentation: 'card' }} />
      <Stack.Screen name="feedback" options={{ presentation: 'modal' }} />
      <Stack.Screen name="settings/[section]" options={{ presentation: 'card' }} />
      <Stack.Screen name="route" />
      <Stack.Screen name="koppeling" />
      <Stack.Screen name="koppelen" />
      <Stack.Screen name="instellingen" options={{ presentation: 'card' }} />
    </Stack>
    {!ready ? <View style={StyleSheet.absoluteFill}><View style={{ flex: 1, backgroundColor: colors.bg }} /></View> : seg[0] === 'koppeling' ? null : !picked ? (seg[0] !== 'profiles' ? <Redirect href={`/profiles${back}`} /> : null) : !onboarded && seg[0] !== 'welcome' ? <Redirect href="/welcome" /> : null}
    </>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({ BarlowCondensed_700Bold, BarlowCondensed_800ExtraBold_Italic });
  if (!loaded) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  return (
    <PlanProvider>
      <StatusBar style="dark" />
      <View style={{ flex: 1, width: '100%', maxWidth: Platform.OS === 'web' ? 480 : undefined, alignSelf: 'center', backgroundColor: colors.bg }}>
      <Shell />
      </View>
    </PlanProvider>
  );
}
