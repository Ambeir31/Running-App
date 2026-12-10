import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName = 'today' | 'plan' | 'calendar' | 'progress' | 'goal' | 'settings' | 'coach';

export const TabIcon = ({ name, color, size = 24 }: { name: IconName; color: string; size?: number }) => {
  const p = { stroke: color, strokeWidth: 2, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'today' && <><Path d="M13 2 4 14h7l-1 8 9-12h-7z" {...p} /></>}
      {name === 'plan' && <><Path d="M9 6h11M9 12h11M9 18h11" {...p} /><Circle cx="4.5" cy="6" r="1.2" fill={color} stroke={color} /><Circle cx="4.5" cy="12" r="1.2" fill={color} stroke={color} /><Circle cx="4.5" cy="18" r="1.2" fill={color} stroke={color} /></>}
      {name === 'calendar' && <><Rect x="3.5" y="5" width="17" height="15" rx="3" {...p} /><Path d="M8 3v4M16 3v4M3.5 10h17" {...p} /><Rect x="7" y="13" width="3" height="3" rx="0.6" fill={color} stroke="none" /></>}
      {name === 'progress' && <><Path d="M4 19V5M4 19h16" {...p} /><Path d="m8 14 4-4 3 3 5-6" {...p} /></>}
      {name === 'settings' && <><Circle cx="12" cy="12" r="3" {...p} /><Path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" {...p} /></>}
      {name === 'coach' && <><Path d="M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8z" {...p} /><Path d="M4.5 21a7.5 7.5 0 0 1 15 0" {...p} /><Path d="m9.5 16 2 2 3.5-4" {...p} /></>}
      {name === 'goal' && <><Circle cx="12" cy="12" r="9" {...p} /><Circle cx="12" cy="12" r="5" {...p} /><Circle cx="12" cy="12" r="1.2" fill={color} stroke={color} /></>}
    </Svg>
  );
};
