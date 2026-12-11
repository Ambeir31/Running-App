import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { usePlan } from '@/state/PlanContext';
import { applyWebTheme, DEFAULT_ACCENT, palette, Palette, THEME_KEY, ThemeMode } from './theme';

interface Theme { c: Palette; mode: ThemeMode; accent: string }
const Ctx = createContext<Theme>({ c: palette('light'), mode: 'light', accent: DEFAULT_ACCENT });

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
  const mode: ThemeMode = appearance?.mode && appearance.mode !== 'auto' ? appearance.mode : system === 'dark' ? 'dark' : 'light';
  const accent = appearance?.accent ?? DEFAULT_ACCENT;
  const value = useMemo(() => ({ c: palette(mode, accent), mode, accent }), [mode, accent]);
  useEffect(() => {
    applyWebTheme(value.c, mode);
    if (Platform.OS === 'web') try { localStorage.setItem(THEME_KEY, JSON.stringify({ mode, accent })); } catch { /* private mode */ }
  }, [value, mode, accent]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
