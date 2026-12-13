import React, { useEffect, useState } from 'react';
import { Animated, Platform, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useResolve } from './ThemeContext';

export type IconName =
  | 'home' | 'today' | 'plan' | 'calendar' | 'progress' | 'goal' | 'settings' | 'coach'
  | 'back' | 'close' | 'chevron' | 'arrow' | 'check' | 'route' | 'clock' | 'heart' | 'flag' | 'pulse' | 'plus' | 'sun' | 'moon' | 'link' | 'user' | 'sparkle';

export type Weight = '300' | '400' | '500' | '600' | '700';
/** Line width per text weight: an icon next to text gets the stroke that matches that text. */
export const STROKE: Record<Weight, number> = { '300': 1.35, '400': 1.55, '500': 1.75, '600': 2, '700': 2.25 };

type IconProps = { name: IconName; color: string; size?: number; stroke?: number; weight?: Weight };

/** Line icons, drawn in the given colour. Pass `weight` = the font weight of the text next to it. Accepts theme colours (`colors.x`). */
export const TabIcon = ({ name, color: raw, size = 22, stroke, weight = '500' }: IconProps) => {
  const color = useResolve()(raw);
  stroke ??= STROKE[weight];
  const p = { stroke: color, strokeWidth: stroke, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const dot = (cx: number, cy: number, r = 1.1) => <Circle cx={cx} cy={cy} r={r} fill={color} stroke="none" />;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'home' && <><Path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" {...p} /></>}
      {name === 'today' && <><Path d="M13 2 4 14h7l-1 8 9-12h-7z" {...p} /></>}
      {name === 'plan' && <><Path d="M9 6h11M9 12h11M9 18h11" {...p} />{dot(4.5, 6)}{dot(4.5, 12)}{dot(4.5, 18)}</>}
      {name === 'calendar' && <><Rect x="3.5" y="5" width="17" height="15" rx="4" {...p} /><Path d="M8 3v4M16 3v4M3.5 10h17" {...p} />{dot(8.5, 14.5)}{dot(12, 14.5)}{dot(15.5, 14.5)}</>}
      {name === 'progress' && <><Path d="M5 20V12M10 20V7M15 20v-5M20 20V4" {...p} /></>}
      {name === 'settings' && <><Circle cx="12" cy="12" r="3" {...p} /><Path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" {...p} /></>}
      {name === 'coach' && <><Circle cx="12" cy="8" r="3.8" {...p} /><Path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" {...p} /></>}
      {name === 'goal' && <><Circle cx="12" cy="12" r="8.5" {...p} /><Circle cx="12" cy="12" r="4.5" {...p} />{dot(12, 12, 1.3)}</>}
      {name === 'back' && <Path d="M15 5l-7 7 7 7" {...p} />}
      {name === 'close' && <Path d="M6 6l12 12M18 6 6 18" {...p} />}
      {name === 'chevron' && <Path d="M9 5l7 7-7 7" {...p} />}
      {name === 'arrow' && <Path d="M5 12h14M13 6l6 6-6 6" {...p} />}
      {name === 'check' && <Path d="M5 12.5l4.5 4.5L19 7.5" {...p} />}
      {name === 'plus' && <Path d="M12 5v14M5 12h14" {...p} />}
      {name === 'route' && <><Circle cx="6" cy="18" r="2.2" {...p} /><Circle cx="18" cy="6" r="2.2" {...p} /><Path d="M8.2 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.8" {...p} /></>}
      {name === 'clock' && <><Circle cx="12" cy="12" r="8.5" {...p} /><Path d="M12 7.5V12l3 2" {...p} /></>}
      {name === 'heart' && <Path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" {...p} />}
      {name === 'pulse' && <Path d="M3 12h4l2.5-6 4 12 2.5-6H21" {...p} />}
      {name === 'flag' && <><Path d="M5 21V4" {...p} /><Path d="M5 4h11l-2 4 2 4H5" {...p} /></>}
      {name === 'sun' && <><Circle cx="12" cy="12" r="4" {...p} /><Path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" {...p} /></>}
      {name === 'moon' && <Path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" {...p} />}
      {name === 'link' && <><Path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" {...p} /><Path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" {...p} /></>}
      {name === 'user' && <><Circle cx="12" cy="8.5" r="3.8" {...p} /><Path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" {...p} /></>}
      {name === 'sparkle' && <Path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" {...p} />}
    </Svg>
  );
};

export const Icon = TabIcon;

const web = Platform.OS === 'web';
/**
 * An icon that changes (e.g. arrow → check): the outgoing icon fades out while it blurs (blur 4px),
 * the new one fades in sharp.
 */
export function SwapIcon(props: IconProps) {
  const { name, size = 22 } = props;
  const [cur, setCur] = useState(name);
  const [prev, setPrev] = useState<IconName | null>(null);
  const [t] = useState(() => new Animated.Value(1));
  if (name !== cur) { setPrev(cur); setCur(name); } // derive during render, animate below
  useEffect(() => {
    if (!prev) return;
    t.setValue(0);
    const a = Animated.timing(t, { toValue: 1, duration: 240, useNativeDriver: !web });
    a.start(({ finished }) => finished && setPrev(null));
    return () => a.stop();
  }, [cur, prev, t]);
  const out = { opacity: t.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), ...(web ? { filter: t.interpolate({ inputRange: [0, 1], outputRange: ['blur(0px)', 'blur(4px)'] }) } : {}) };
  return (
    <View style={{ width: size, height: size }}>
      {prev && <Animated.View style={[{ position: 'absolute' }, out as object]}><TabIcon {...props} name={prev} /></Animated.View>}
      <Animated.View style={{ position: 'absolute', opacity: prev ? t : 1 }}><TabIcon {...props} name={cur} /></Animated.View>
    </View>
  );
}
