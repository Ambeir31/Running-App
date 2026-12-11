import { Platform } from 'react-native';

export type ThemeMode = 'light' | 'dark';
export type ModeChoice = 'auto' | ThemeMode;

/** The accent colours a profile can pick. `light` is used on light backgrounds, `dark` (brighter) in dark mode, `neon` for routes on the map. */
export const ACCENTS = [
  { id: 'groen', name: 'Groen', light: '#0F4D36', dark: '#4ADE9A', neon: '#39FF88' },
  { id: 'petrol', name: 'Petrol', light: '#0E6B66', dark: '#2DD4BF', neon: '#1FFFE1' },
  { id: 'blauw', name: 'Blauw', light: '#1D4ED8', dark: '#60A5FA', neon: '#33B5FF' },
  { id: 'paars', name: 'Paars', light: '#6D28D9', dark: '#A78BFA', neon: '#C25BFF' },
  { id: 'roze', name: 'Roze', light: '#BE185D', dark: '#F472B6', neon: '#FF2FD1' },
  { id: 'rood', name: 'Rood', light: '#B42318', dark: '#F87171', neon: '#FF3B4E' },
  { id: 'oranje', name: 'Oranje', light: '#C2410C', dark: '#FB923C', neon: '#FF8A00' },
  { id: 'grafiet', name: 'Grafiet', light: '#1F2A27', dark: '#E5E9E7', neon: '#D6FF2E' },
] as const;
export type AccentId = (typeof ACCENTS)[number]['id'];
export const DEFAULT_ACCENT: AccentId = 'groen';
/** Fluorescent version of a profile's accent, used for routes on the map. */
export const neonOf = (id: string) => (ACCENTS.find((a) => a.id === id) ?? ACCENTS[0]).neon;

export interface Palette {
  bg: string; surface: string; card: string; cardAlt: string; line: string; text: string; muted: string;
  accent: string; accentDark: string; accentSoft: string; accentTint: string; onAccent: string;
  highlight: string; onHighlight: string;
  hero: string; onHero: string; heroMuted: string; heroFill: string; heroLine: string;
  danger: string; ok: string; warn: string; okSoft: string; okText: string; warnSoft: string; warnText: string; dangerSoft: string;
  overlay: string; glass: string; busy: string;
}

const hex = (h: string) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = (c: number[]) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
/** Mix colour a into b; t = share of a. */
export const mix = (a: string, b: string, t: number) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v * t + y[i] * (1 - t))); };
const luminance = (h: string) => { const [r, g, b] = hex(h).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const readableOn = (h: string) => (luminance(h) > 0.4 ? '#0A0D0C' : '#FFFFFF');

/** Full colour set for a mode and accent. Neutrals are calm greys with a hint of green. */
export function palette(mode: ThemeMode, accentId: string = DEFAULT_ACCENT): Palette {
  const a = ACCENTS.find((x) => x.id === accentId) ?? ACCENTS[0];
  const dark = mode === 'dark';
  const base = dark
    ? { bg: '#0A0D0C', surface: '#141917', card: '#1C2220', cardAlt: '#28302D', line: 'rgba(255,255,255,0.09)', text: '#EDF1EF', muted: '#8F9A95' }
    : { bg: '#F4F6F5', surface: '#FFFFFF', card: '#ECEFED', cardAlt: '#DDE3E0', line: 'rgba(16,24,21,0.09)', text: '#101815', muted: '#63706A' };
  const accent = dark ? a.dark : a.light;
  return {
    ...base,
    accent,
    accentDark: dark ? mix(accent, '#FFFFFF', 0.8) : mix(accent, '#000000', 0.75),
    accentSoft: mix(accent, dark ? '#141917' : '#FFFFFF', 0.55),
    accentTint: mix(accent, dark ? '#141917' : '#FFFFFF', dark ? 0.18 : 0.1),
    onAccent: readableOn(accent),
    highlight: a.dark,
    onHighlight: readableOn(a.dark),
    hero: dark ? '#1A211F' : '#141A18',
    onHero: '#FFFFFF',
    heroMuted: 'rgba(255,255,255,0.72)',
    heroFill: 'rgba(255,255,255,0.10)',
    heroLine: 'rgba(255,255,255,0.16)',
    danger: dark ? '#F87171' : '#B3382B',
    ok: dark ? '#4ADE80' : '#2E8B57',
    warn: dark ? '#F5A524' : '#B86E00',
    okSoft: dark ? 'rgba(74,222,128,0.14)' : '#DDF1E6',
    okText: dark ? '#86EFAC' : '#17623B',
    warnSoft: dark ? 'rgba(245,165,36,0.15)' : '#FBEBD3',
    warnText: dark ? '#FCD34D' : '#7A4500',
    dangerSoft: dark ? 'rgba(248,113,113,0.15)' : '#FBE3E0',
    overlay: dark ? 'rgba(0,0,0,0.6)' : 'rgba(10,16,14,0.35)',
    glass: dark ? 'rgba(24,30,28,0.86)' : 'rgba(255,255,255,0.86)',
    busy: dark ? '#55615C' : '#9AA6A0',
  };
}

const KEYS = Object.keys(palette('light')) as (keyof Palette)[];

/**
 * Colours for styles. On the web every value is a CSS variable, so switching light/dark or the accent
 * recolours the whole app at once (also styles created at module level). Native uses the light palette.
 * SVG and the map need real colour values: use `useTheme()` from ThemeContext there.
 */
export const colors: Palette = Platform.OS === 'web'
  ? (Object.fromEntries(KEYS.map((k) => [k, `var(--c-${k})`])) as unknown as Palette)
  : palette('light');

/** Write a palette into the page's CSS variables (web only). */
export function applyWebTheme(p: Palette, mode: ThemeMode) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const root = document.documentElement;
  KEYS.forEach((k) => root.style.setProperty(`--c-${k}`, p[k]));
  root.style.colorScheme = mode;
  document.body && (document.body.style.backgroundColor = p.bg);
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) { meta = document.createElement('meta'); meta.setAttribute('name', 'theme-color'); document.head.appendChild(meta); }
  meta.setAttribute('content', p.bg);
}

// Apply the last used theme straight away, so the first frame has the right colours.
export const THEME_KEY = 'running-app/theme';
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  let mode: ThemeMode = window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  let accent: string = DEFAULT_ACCENT;
  try { const saved = JSON.parse(localStorage.getItem(THEME_KEY) ?? 'null'); if (saved?.mode) mode = saved.mode; if (saved?.accent) accent = saved.accent; } catch { /* first visit */ }
  applyWebTheme(palette(mode, accent), mode);
}

export const radius = { card: 28, tile: 24, pill: 999, input: 16 };
/** No custom fonts: the system font (SF Pro on iPhone) with weight contrast. Big numbers are light. */
export const fonts = { heading: undefined, italic: undefined } as { heading?: string; italic?: string };
export const type = {
  number: { fontWeight: '300' as const, letterSpacing: -1.5 },
  title: { fontWeight: '700' as const, letterSpacing: -0.6 },
};
/** Very soft shadow for floating elements only (tab bar, sheets). Cards use a hairline instead. */
export const shadow = { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 4 } as const;

/** Profile avatar colours (picker); the active profile's avatar uses its own accent. */
export const AVATAR_TINTS = ['#0F4D36', '#1D4ED8', '#BE185D', '#C2410C', '#6D28D9', '#0E6B66'];
