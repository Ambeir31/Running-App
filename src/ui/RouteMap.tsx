import Svg, { Circle, Polyline } from 'react-native-svg';
import { projectPoints } from '@/routes/gpx';
import { LatLon } from '@/routes/types';
import { colors } from './theme';

export interface MapMarker { pos: LatLon; label: string }
export interface RouteMapProps { points: LatLon[]; markers?: MapMarker[]; height?: number }

/** Native fallback: simple outline of the route (the real map is the web version). */
export default function RouteMap({ points, height = 260 }: RouteMapProps) {
  const pts = projectPoints(points, 320, 220);
  return (
    <Svg width="100%" height={height} viewBox="0 0 320 220">
      <Polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={colors.accent} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
      {pts[0] && <Circle cx={pts[0][0]} cy={pts[0][1]} r={7} fill={colors.text} />}
    </Svg>
  );
}
