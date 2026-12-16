import { Platform } from 'react-native';

export type ThemeMode = 'light' | 'dark';
export type ModeChoice = 'auto' | ThemeMode;

// ---------- OKLCH colour maths ----------
// Palettes are built in OKLCH (perceptual lightness, chroma, hue) instead of HSL: two colours with the
// same L really look equally light, whatever their hue. Values are converted to sRGB hex, so they work
// in SVG, the map and native too.
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const enc = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const hexRgb = (h: string) => { const n = parseInt(h.slice(1, 7), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgbHex = (c: number[]) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
function labToLinear(L: number, a: number, b: number) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
function hexToLab(h: string) {
  const [r, g, b] = hexRgb(h).map((v) => lin(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const linToHex = (c: number[]) => rgbHex(c.map((v) => enc(Math.max(0, Math.min(1, v))) * 255));
/** OKLCH → hex. Out-of-gamut colours keep their lightness and hue and lose chroma until they fit. */
export function oklch(L: number, C: number, H: number): string {
  let c = C;
  for (let i = 0; i < 40; i++) {
    const rad = (H * Math.PI) / 180;
    const rgb = labToLinear(L, c * Math.cos(rad), c * Math.sin(rad));
    if (rgb.every((v) => v >= -0.0005 && v <= 1.0005) || c < 0.001) return linToHex(rgb);
    c *= 0.94;
  }
  return linToHex(labToLinear(L, 0, 0));
}
/** Same, with transparency (rgba, works everywhere). */
export const oklcha = (L: number, C: number, H: number, alpha: number) => { const [r, g, b] = hexRgb(oklch(L, C, H)); return `rgba(${r},${g},${b},${alpha})`; };
/** Lightness of a colour in OKLCH (0–1). */
export const lightnessOf = (h: string) => hexToLab(h)[0];
/** Mix colour a into b (t = share of a), in OKLab so the in-between stays clean instead of muddy. */
export const mix = (a: string, b: string, t: number) => { const x = hexToLab(a), y = hexToLab(b); return linToHex(labToLinear(...(x.map((v, i) => v * t + y[i] * (1 - t)) as [number, number, number]))); };
/** CSS gradient interpolated in OKLCH (web), so it does not turn grey in the middle. E.g. gradient(90, blue, orange). */
export const gradient = (deg: number, ...stops: string[]) => `linear-gradient(${deg}deg in oklch, ${stops.join(', ')})`;
const luminance = (h: string) => { const [r, g, b] = hexRgb(h).map((v) => lin(v / 255)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const readableOn = (h: string) => (luminance(h) > 0.4 ? '#0A0D0C' : '#FFFFFF');

// ---------- Accents ----------
/** Accent hues. Every accent shares one lightness per use, so no colour looks heavier than another. */
const HUES = [
  { id: 'groen', name: 'Groen', h: 158, c: 0.13 },
  { id: 'petrol', name: 'Petrol', h: 190, c: 0.11 },
  { id: 'blauw', name: 'Blauw', h: 262, c: 0.19 },
  { id: 'paars', name: 'Paars', h: 298, c: 0.19 },
  { id: 'roze', name: 'Roze', h: 352, c: 0.18 },
  { id: 'rood', name: 'Rood', h: 27, c: 0.17 },
  { id: 'oranje', name: 'Oranje', h: 50, c: 0.16 },
  { id: 'grafiet', name: 'Grafiet', h: 165, c: 0.012 },
] as const;
/** `light` on light backgrounds (L 0.45), `dark` (brighter, L 0.80) in dark mode, `neon` (L 0.88, max chroma) for routes on the map. */
export const ACCENTS = HUES.map((x) => ({
  id: x.id, name: x.name,
  light: oklch(0.45, x.c, x.h),
  dark: oklch(0.8, x.c * 0.85, x.h),
  neon: x.id === 'grafiet' ? oklch(0.93, 0.22, 122) : oklch(0.86, 0.3, x.h),
}));
export type AccentId = (typeof HUES)[number]['id'];
export const DEFAULT_ACCENT: AccentId = 'groen';
/** Fluorescent version of a profile's accent, used for routes on the map. */
export const neonOf = (id: string) => (ACCENTS.find((a) => a.id === id) ?? ACCENTS[0]).neon;

export interface Palette {
  bg: string; surface: string; raised: string; card: string; cardAlt: string; line: string; text: string; muted: string;
  accent: string; accentInk: string; accentDark: string; accentSoft: string; accentTint: string; onAccent: string;
  highlight: string; onHighlight: string;
  hero: string; onHero: string; heroMuted: string; heroFill: string; heroLine: string;
  danger: string; ok: string; warn: string; okSoft: string; okText: string; warnSoft: string; warnText: string; dangerSoft: string;
  overlay: string; glass: string; busy: string;
}

const N = 165; // neutral hue: grey with a hint of green
/**
 * Full colour set for a mode and accent, built in OKLCH.
 * Depth in dark mode comes from lighter surfaces (bg < surface < raised), because shadows barely show there.
 * Edges are transparent black/white, so they sit right on every background.
 */
export function palette(mode: ThemeMode, accentId: string = DEFAULT_ACCENT): Palette {
  const a = ACCENTS.find((x) => x.id === accentId) ?? ACCENTS[0];
  const dark = mode === 'dark';
  // Depth: every layer is lighter than the one below it. Background (bottom, darkest) → blocks → elements
  // inside a block → floating sheets and menus (top, lightest), in light and dark mode alike.
  const base = dark
    ? { bg: oklch(0.155, 0.006, N), surface: oklch(0.205, 0.008, N), card: oklch(0.245, 0.009, N), cardAlt: oklch(0.285, 0.01, N), raised: oklch(0.32, 0.01, N), line: 'rgba(255,255,255,0.12)', text: oklch(0.95, 0.005, N), muted: oklch(0.7, 0.012, N) }
    : { bg: oklch(0.915, 0.006, N), surface: oklch(0.958, 0.004, N), card: oklch(0.978, 0.003, N), cardAlt: oklch(0.99, 0.002, N), raised: '#FFFFFF', line: 'rgba(0,0,0,0.12)', text: oklch(0.2, 0.012, N), muted: oklch(0.53, 0.014, N) };
  const accent = dark ? a.dark : a.light;
  return {
    ...base,
    accent,
    accentInk: accent,
    accentDark: dark ? mix(accent, '#FFFFFF', 0.8) : mix(accent, '#000000', 0.75),
    accentSoft: mix(accent, base.surface, 0.55),
    accentTint: mix(accent, base.surface, dark ? 0.18 : 0.1),
    onAccent: readableOn(accent),
    highlight: a.dark,
    onHighlight: readableOn(a.dark),
    hero: dark ? oklch(0.25, 0.012, N) : oklch(0.21, 0.012, N),
    onHero: '#FFFFFF',
    heroMuted: 'rgba(255,255,255,0.72)',
    heroFill: 'rgba(255,255,255,0.10)',
    heroLine: 'rgba(255,255,255,0.16)',
    danger: dark ? oklch(0.72, 0.16, 25) : oklch(0.5, 0.17, 28),
    ok: dark ? oklch(0.8, 0.17, 150) : oklch(0.53, 0.12, 152),
    warn: dark ? oklch(0.8, 0.15, 75) : oklch(0.58, 0.13, 65),
    okSoft: dark ? oklcha(0.8, 0.17, 150, 0.14) : oklch(0.94, 0.04, 152),
    okText: dark ? oklch(0.87, 0.12, 150) : oklch(0.42, 0.09, 152),
    warnSoft: dark ? oklcha(0.8, 0.15, 75, 0.15) : oklch(0.94, 0.045, 75),
    warnText: dark ? oklch(0.88, 0.12, 90) : oklch(0.43, 0.09, 65),
    dangerSoft: dark ? oklcha(0.72, 0.16, 25, 0.15) : oklch(0.93, 0.035, 28),
    overlay: dark ? 'rgba(0,0,0,0.6)' : 'rgba(0,0,0,0.32)',
    glass: dark ? oklcha(0.32, 0.01, N, 0.88) : 'rgba(255,255,255,0.86)',
    busy: dark ? oklch(0.48, 0.012, N) : oklch(0.7, 0.012, N),
  };
}

// ---------- Colour patterns (60 / 30 / 10) ----------
// A pattern replaces light/dark and the accent: 60% main colour (background and surfaces),
// 30% second colour (hero cards, active elements), 10% signal colour (buttons, today, progress).
export const SCHEMES = [
  { id: 'storm', name: 'Storm', parts: ['Storm grey', 'Matte black', 'Safety orange'], mode: 'dark' as ThemeMode,
    main: oklch(0.42, 0.014, 240), second: oklch(0.17, 0.004, 240), signal: oklch(0.69, 0.2, 44) },
  { id: 'desert', name: 'Desert', parts: ['Desert sand', 'Olive drab', 'Signal yellow'], mode: 'light' as ThemeMode,
    main: oklch(0.85, 0.05, 80), second: oklch(0.4, 0.07, 118), signal: oklch(0.86, 0.17, 95) },
  { id: 'polar', name: 'Polar', parts: ['Polar white', 'Glacier blue', 'Racing red'], mode: 'light' as ThemeMode,
    main: oklch(0.975, 0.006, 230), second: oklch(0.55, 0.09, 235), signal: oklch(0.52, 0.2, 25) },
] as const;
export type SchemeId = (typeof SCHEMES)[number]['id'];
export const schemeOf = (id?: string) => SCHEMES.find((x) => x.id === id);

/** Fluorescent route colour of a pattern's signal colour. */
export const schemeNeon = (id: string) => ({ storm: oklch(0.78, 0.22, 48), desert: oklch(0.92, 0.2, 100), polar: oklch(0.7, 0.26, 25) } as Record<string, string>)[id];

/** Full colour set for a pattern. */
export function schemePalette(id: string): Palette {
  const x = schemeOf(id) ?? SCHEMES[0];
  const dark = x.mode === 'dark';
  const [L, C, H] = { storm: [0.42, 0.014, 240], desert: [0.85, 0.05, 80], polar: [0.975, 0.006, 230] }[x.id];
  const step = (d: number) => oklch(Math.min(1, L + d), C, H); // lighter/darker shades of the main colour
  const base = palette(x.mode);
  const text = dark ? oklch(0.97, 0.004, H) : x.id === 'desert' ? oklch(0.25, 0.045, 115) : oklch(0.24, 0.03, 245);
  const muted = dark ? oklch(0.8, 0.01, H) : x.id === 'desert' ? oklch(0.43, 0.045, 105) : oklch(0.5, 0.03, 240);
  const onSignal = readableOn(x.signal);
  return {
    ...base,
    // Same depth order as the base palette: the main colour is the bottom layer, every layer above is lighter.
    bg: dark ? x.main : step(x.id === 'polar' ? -0.06 : 0),
    surface: dark ? step(0.05) : step(x.id === 'polar' ? -0.018 : 0.04),
    card: dark ? step(0.09) : step(x.id === 'polar' ? 0.003 : 0.07),
    cardAlt: dark ? step(0.13) : step(x.id === 'polar' ? 0.015 : 0.095),
    raised: dark ? step(0.17) : x.id === 'polar' ? '#FFFFFF' : step(0.12),
    line: dark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)',
    text, muted,
    accent: x.signal,
    // Text and thin lines in the signal colour must stay readable on the main colour.
    accentInk: x.id === 'desert' ? oklch(0.5, 0.11, 85) : dark ? oklch(0.78, 0.17, 50) : x.signal,
    accentDark: mix(x.signal, '#000000', 0.75),
    accentSoft: mix(x.signal, dark ? step(0.05) : '#FFFFFF', 0.55),
    accentTint: mix(x.signal, dark ? step(0.05) : '#FFFFFF', 0.14),
    onAccent: onSignal,
    highlight: x.signal, onHighlight: onSignal,
    hero: x.second,
    glass: dark ? oklcha(0.17, 0.004, 240, 0.88) : x.id === 'desert' ? oklcha(0.89, 0.05, 80, 0.88) : 'rgba(255,255,255,0.86)',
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
  let accent: string = DEFAULT_ACCENT; let scheme: string | undefined;
  try { const saved = JSON.parse(localStorage.getItem(THEME_KEY) ?? 'null'); if (saved?.mode) mode = saved.mode; if (saved?.accent) accent = saved.accent; scheme = saved?.scheme; } catch { /* first visit */ }
  const sc = schemeOf(scheme);
  applyWebTheme(sc ? schemePalette(sc.id) : palette(mode, accent), sc ? sc.mode : mode);
}

export const radius = { card: 28, tile: 24, pill: 999, input: 16 };
/** Nested rounded corners: the inner radius is the outer radius minus the padding between them. */
export const nested = (outer: number, padding: number) => Math.max(0, outer - padding);
/** No custom fonts: the system font (SF Pro on iPhone) with weight contrast. Big numbers are light. */
export const fonts = { heading: undefined, italic: undefined } as { heading?: string; italic?: string };
export const type = {
  number: { fontWeight: '300' as const, letterSpacing: -1.5 },
  title: { fontWeight: '700' as const, letterSpacing: -0.6 },
};
/** Very soft shadow for floating elements only (tab bar, sheets). Cards use a hairline instead. */
export const shadow = { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 4 } as const;

/** Profile avatar colours (picker); the active profile's avatar uses its own accent. */
export const AVATAR_TINTS = ['groen', 'blauw', 'roze', 'oranje', 'paars', 'petrol'].map((id) => ACCENTS.find((a) => a.id === id)!.light);
