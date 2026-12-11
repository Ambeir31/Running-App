import { router } from 'expo-router';
import { View } from 'react-native';
import { Heading, IconButton, Kicker } from './components';
import { TabIcon } from './icons';
import { colors } from './theme';

/** Round back button, small label and a title. `fallback` is used when there is no screen to go back to. */
export function ScreenHeader({ title, kicker, light, fallback = '/', right }: { title: string; kicker?: string; light?: string; fallback?: string; right?: React.ReactNode }) {
  const back = () => (router.canGoBack() ? router.back() : router.replace(fallback as never));
  return (
    <View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <IconButton a11y="Terug" onPress={back}><TabIcon name="back" color={colors.text} size={18} /></IconButton>
        {right}
      </View>
      {kicker ? <Kicker style={{ marginTop: 18 }}>{kicker}</Kicker> : <View style={{ height: 18 }} />}
      <Heading size={30} light={light}>{title}</Heading>
    </View>
  );
}
