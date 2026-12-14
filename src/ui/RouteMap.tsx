import { View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { projectPoints } from '@/routes/gpx';
import { LatLon } from '@/routes/types';
import { colors } from './theme';

export interface MapMarker { pos: LatLon; label: string }
export interface MapRoute { id: string; points: LatLon[]; color: string }
export interface RouteMapProps {
  routes: MapRoute[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  markers?: MapMarker[];
  start?: LatLon | null;
  /** Colour of the start dot (the profile's route colour). */
  accentColor?: string;
  /** Space covered by the floating controls, so the route stays visible. */
  topInset?: number;
  bottomInset?: number;
  /** Lets the person move the start: drag the start pin, or (with `picking`) tap the map. */
  onPickStart?: (p: LatLon) => void;
  /** Next tap on the map sets the start. */
  picking?: boolean;
}

/** Native fallback: outlines of the routes (the real 3D map is the web version). */
export default function RouteMap({ routes, selectedId, topInset = 0, bottomInset = 0 }: RouteMapProps) {
  const all = routes.flatMap((r) => r.points);
  const projected = projectPoints(all, 320, 440, 24);
  const offsets = routes.reduce<number[]>((a, r, i) => { a.push((a[i - 1] ?? 0) + (i ? routes[i - 1].points.length : 0)); return a; }, []);
  return (
    <View style={{ flex: 1, backgroundColor: colors.cardAlt, paddingTop: topInset, paddingBottom: bottomInset }}>
      <Svg width="100%" height="100%" viewBox="0 0 320 440">
        {routes.map((r, i) => {
          const pts = projected.slice(offsets[i], offsets[i] + r.points.length);
          const sel = r.id === selectedId;
          return <Polyline key={r.id} points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={r.color} strokeOpacity={sel ? 1 : 0.4} strokeWidth={sel ? 6 : 3} strokeLinejoin="round" strokeLinecap="round" />;
        })}
        {projected[0] && <Circle cx={projected[0][0]} cy={projected[0][1]} r={7} fill={colors.text} />}
      </Svg>
    </View>
  );
}
