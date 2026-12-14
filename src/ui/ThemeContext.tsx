import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { usePlan } from '@/state/PlanContext';
import { applyWebTheme, DEFAULT_ACCENT, neonOf, palette, Palette, schemeNeon, schemeOf, schemePalette, THEME_KEY, ThemeMode } from './theme';

interface Theme { c: Palette; mode: ThemeMode; accent: string; /** Fluorescent route colour. */ neon: string; scheme?: string }
const Ctx = createContext<Theme>({ c: palette('light'), mode: 'light', accent: DEFAULT_ACCENT, neon: neonOf(DEFAULT_ACCENT) });

/** Resolved colours (real hex values) for SVG, the map and anything that computes with colours. */
export const useTheme = () => useContext(Ctx);

/** Turns a `colors.x` value (a CSS variable on the web) into a real colour, for SVG and the map. */
export function useResolve() {
  const { c } = useContext(Ctx);
  return (col: string) => { const m = /^var\(--c-(\w+)\)$/.exec(col); return m ? c[m[1] as keyof Palette] : col; };
}

/** Picks light/dark (the phone's setting unless the profile chose one) and the profile's accent. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { appearance } = usePlan();
  const system = useColorScheme();
  const sc = schemeOf(appearance?.scheme);
  const own: ThemeMode = appearance?.mode && appearance.mode !== 'auto' ? appearance.mode : system === 'dark' ? 'dark' : 'light';
  const mode: ThemeMode = sc ? sc.mode : own;
  const accent = appearance?.accent ?? DEFAULT_ACCENT;
  const scheme = sc?.id;
  const value = useMemo(() => (scheme
    ? { c: schemePalette(scheme), mode, accent, neon: schemeNeon(scheme), scheme }
    : { c: palette(mode, accent), mode, accent, neon: neonOf(accent) }), [mode, accent, scheme]);
  useEffect(() => {
    applyWebTheme(value.c, mode);
    if (Platform.OS === 'web') try { localStorage.setItem(THEME_KEY, JSON.stringify({ mode: own, accent, scheme })); } catch { /* private mode */ }
  }, [value, mode, own, accent, scheme]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
