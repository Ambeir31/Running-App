import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { colors, oklch } from './theme';
import { useResolve } from './ThemeContext';

export const Ring = ({ value, size = 96, stroke = 8, color = colors.accent, track = colors.card, children }: { value: number; size?: number; stroke?: number; color?: string; track?: string; children?: React.ReactNode }) => {
  const res = useResolve(); color = res(color); track = res(track);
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
            {showValues && data.length <= 10 && <Text style={{ fontSize: 11, color: colors.muted, fontWeight: '600', marginBottom: 4 }}>{d.value > 0 ? Math.round(d.value) : ''}</Text>}
            <View style={{ width: '100%', height: Math.max(ph, h, 3), justifyContent: 'flex-end' }}>
              {d.planned !== undefined && <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: Math.max(ph, 3), borderRadius: 999, backgroundColor: colors.card }} />}
              <View style={{ height: Math.max(h, d.value > 0 ? 3 : 0), borderRadius: 999, backgroundColor: d.highlight ? hi : d.dim ? colors.cardAlt : color }} />
            </View>
            <Text style={{ fontSize: 11, color: d.highlight ? colors.accentInk : colors.muted, fontWeight: d.highlight ? '700' : '500', marginTop: 6 }} numberOfLines={1}>{d.label}</Text>
          </View>
        );
      })}
    </View>
  );
};

export const ZONES = [
  // Sequential ramp in OKLCH: equal steps in perceived lightness, one hue.
  { key: 'z1', label: 'Z1', name: 'Herstel', color: oklch(0.9, 0.04, 158) },
  { key: 'z2', label: 'Z2', name: 'Rustig', color: oklch(0.77, 0.08, 158) },
  { key: 'z3', label: 'Z3', name: 'Stevig', color: oklch(0.63, 0.1, 158) },
  { key: 'z4', label: 'Z4', name: 'Drempel', color: oklch(0.47, 0.085, 158) },
  { key: 'z5', label: 'Z5', name: 'Maximaal', color: oklch(0.3, 0.05, 158) },
] as const;

/** Heart-rate zone strip with the training's zone range highlighted. */
export const ZoneBar = ({ zones, active, quiet }: { zones: Record<string, [number, number]>; active: string[]; quiet?: boolean }) => (
  <View>
    <View style={{ flexDirection: 'row', gap: quiet ? 3 : 4 }}>
      {ZONES.map((z) => {
        const on = active.includes(z.key);
        // quiet: thin and muted, for a calm reference on Home; today's zone a bit stronger
        if (quiet) return (
          <View key={z.key} style={{ flex: 1 }}>
            <View style={{ height: on ? 6 : 4, borderRadius: 3, backgroundColor: z.color, opacity: on ? 0.95 : 0.4, marginTop: on ? 0 : 1 }} />
            <Text numberOfLines={1} style={{ fontSize: 10.5, fontWeight: on ? '600' : '500', color: on ? colors.text : colors.muted, marginTop: 5 }}>{z.label} {z.name}</Text>
            <Text style={{ fontSize: 10, color: colors.muted }}>{zones[z.key][0]}–{zones[z.key][1]}</Text>
          </View>
        );
        return (
          <View key={z.key} style={{ flex: 1, opacity: on ? 1 : 0.35 }}>
            <View style={{ height: on ? 16 : 10, borderRadius: 6, backgroundColor: z.color, marginTop: on ? 0 : 3, borderWidth: on ? 2 : 0, borderColor: colors.text }} />
            <Text style={{ fontSize: 11, fontWeight: '700', color: colors.text, marginTop: 4 }}>{z.label}</Text>
            <Text style={{ fontSize: 10, color: colors.muted }}>{zones[z.key][0]}–{zones[z.key][1]}</Text>
          </View>
        );
      })}
    </View>
  </View>
);

export const BigNumber = ({ value, unit, color }: { value: string; unit?: string; color?: string }) => (
  <Text style={{ fontSize: 68, lineHeight: 74, fontWeight: '200', letterSpacing: -2.5, color: color ?? colors.text }}>
    {value}{unit ? <Text style={{ fontSize: 22, fontWeight: '500', letterSpacing: 0 }}> {unit}</Text> : null}
  </Text>
);
