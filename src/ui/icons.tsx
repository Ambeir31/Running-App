import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName = 'today' | 'plan' | 'calendar' | 'progress' | 'goal';

export const TabIcon = ({ name, color, size = 24 }: { name: IconName; color: string; size?: number }) => {
  const p = { stroke: color, strokeWidth: 2, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'today' && <><Path d="M13 2 4 14h7l-1 8 9-12h-7z" {...p} /></>}
      {name === 'plan' && <><Path d="M9 6h11M9 12h11M9 18h11" {...p} /><Circle cx="4.5" cy="6" r="1.2" fill={color} stroke={color} /><Circle cx="4.5" cy="12" r="1.2" fill={color} stroke={color} /><Circle cx="4.5" cy="18" r="1.2" fill={color} stroke={color} /></>}
      {name === 'calendar' && <><Rect x="3.5" y="5" width="17" height="15" rx="3" {...p} /><Path d="M8 3v4M16 3v4M3.5 10h17" {...p} /><Rect x="7" y="13" width="3" height="3" rx="0.6" fill={color} stroke="none" /></>}
      {name === 'progress' && <><Path d="M4 19V5M4 19h16" {...p} /><Path d="m8 14 4-4 3 3 5-6" {...p} /></>}
      {name === 'goal' && <><Circle cx="12" cy="12" r="9" {...p} /><Circle cx="12" cy="12" r="5" {...p} /><Circle cx="12" cy="12" r="1.2" fill={color} stroke={color} /></>}
    </Svg>
  );
};
