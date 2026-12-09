import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { colors, fonts } from './theme';

export const Ring = ({ value, size = 96, stroke = 10, color = colors.accent, track = colors.cardAlt, children }: { value: number; size?: number; stroke?: number; color?: string; track?: string; children?: React.ReactNode }) => {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, value));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={`${Math.round(v * 100)} procent`}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c * v} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      {children}
    </View>
  );
};

export interface BarDatum { label: string; value: number; planned?: number; highlight?: boolean; dim?: boolean; note?: string }

/** Vertical bars. `planned` draws a faint outline bar behind the value (planned vs done). */
export const Bars = ({ data, height = 110, color = colors.accent, hi = colors.highlight, showValues = true }: { data: BarDatum[]; height?: number; color?: string; hi?: string; showValues?: boolean }) => {
  const max = Math.max(1, ...data.map((d) => Math.max(d.value, d.planned ?? 0)));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: data.length > 14 ? 2 : 6, height: height + 34 }}>
      {data.map((d, i) => {
        const h = (d.value / max) * height, ph = ((d.planned ?? 0) / max) * height;
        return (
          <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }} accessibilityLabel={`${d.label}: ${d.value}`}>
            {showValues && data.length <= 10 && <Text style={{ fontSize: 11, color: colors.muted, fontWeight: '700', marginBottom: 3 }}>{d.value > 0 ? Math.round(d.value) : ''}</Text>}
            <View style={{ width: '100%', height: Math.max(ph, h, 3), justifyContent: 'flex-end' }}>
              {d.planned !== undefined && <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: Math.max(ph, 3), borderRadius: 6, borderWidth: 1.5, borderColor: colors.cardAlt, backgroundColor: colors.card }} />}
              <View style={{ height: Math.max(h, d.value > 0 ? 3 : 0), borderRadius: 6, backgroundColor: d.highlight ? hi : d.dim ? colors.cardAlt : color, borderWidth: d.highlight ? 1.5 : 0, borderColor: colors.accent }} />
            </View>
            <Text style={{ fontSize: 11, color: d.highlight ? colors.accent : colors.muted, fontWeight: d.highlight ? '800' : '600', marginTop: 5 }} numberOfLines={1}>{d.label}</Text>
          </View>
        );
      })}
    </View>
  );
};

export const ZONES = [
  { key: 'z1', label: 'Z1', name: 'Herstel', color: '#CFE5D8' },
  { key: 'z2', label: 'Z2', name: 'Rustig', color: '#8CC7A5' },
  { key: 'z3', label: 'Z3', name: 'Stevig', color: '#4F9E78' },
  { key: 'z4', label: 'Z4', name: 'Drempel', color: '#1E5A44' },
  { key: 'z5', label: 'Z5', name: 'Maximaal', color: '#0A2A20' },
] as const;

/** Heart-rate zone strip with the training's zone range highlighted. */
export const ZoneBar = ({ zones, active }: { zones: Record<string, [number, number]>; active: string[] }) => (
  <View>
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {ZONES.map((z) => {
        const on = active.includes(z.key);
        return (
          <View key={z.key} style={{ flex: 1, opacity: on ? 1 : 0.35 }}>
            <View style={{ height: on ? 16 : 10, borderRadius: 6, backgroundColor: z.color, marginTop: on ? 0 : 3, borderWidth: on ? 2 : 0, borderColor: colors.highlight }} />
            <Text style={{ fontSize: 11, fontWeight: '800', color: colors.text, marginTop: 4 }}>{z.label}</Text>
            <Text style={{ fontSize: 10, color: colors.muted }}>{zones[z.key][0]}–{zones[z.key][1]}</Text>
          </View>
        );
      })}
    </View>
  </View>
);

export const BigNumber = ({ value, unit, color }: { value: string; unit?: string; color?: string }) => (
  <Text style={{ fontFamily: fonts.italic, fontSize: 64, lineHeight: 66, color: color ?? colors.text, textTransform: 'uppercase' }}>
    {value}{unit ? <Text style={{ fontSize: 24 }}> {unit}</Text> : null}
  </Text>
);
