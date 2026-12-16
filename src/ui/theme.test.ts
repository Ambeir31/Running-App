jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
import { ACCENTS, gradient, lightnessOf, mix, nested, oklch, palette, SCHEMES, schemePalette } from './theme';

describe('OKLCH palette', () => {
  it('converts OKLCH to the same sRGB as CSS', () => {
    expect(oklch(0.628, 0.2577, 29.23)).toBe('#ff0000'); // CSS red
    expect(oklch(1, 0, 0)).toBe('#ffffff');
    expect(oklch(0, 0, 0)).toBe('#000000');
  });
  it('gives every accent the same perceived lightness per use', () => {
    for (const a of ACCENTS) {
      expect(lightnessOf(a.light)).toBeCloseTo(0.45, 2);
      expect(lightnessOf(a.dark)).toBeCloseTo(0.8, 2);
    }
  });
  it('mixes in OKLab: blue + orange stays colourful in the middle', () => {
    const m = mix('#0000ff', '#ffa500', 0.5);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(m.slice(i, i + 2), 16));
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeGreaterThan(40); // not grey
  });
  it('edges are transparent, dark mode lifts floating surfaces', () => {
    expect(palette('light').line).toMatch(/^rgba\(0,0,0,/);
    expect(palette('dark').line).toMatch(/^rgba\(255,255,255,/);
  });
  it('builds depth: darkest layer at the bottom, lightest on top, in every mode and pattern', () => {
    const layers = ['bg', 'surface', 'card', 'cardAlt', 'raised'] as const;
    for (const p of [palette('light'), palette('dark'), ...SCHEMES.map((x) => schemePalette(x.id))]) {
      const L = layers.map((k) => lightnessOf(p[k]));
      for (let i = 1; i < L.length; i++) expect(L[i]).toBeGreaterThan(L[i - 1]);
    }
  });
  it('helpers', () => {
    expect(gradient(90, 'blue', 'orange')).toBe('linear-gradient(90deg in oklch, blue, orange)');
    expect(nested(28, 18)).toBe(10);
  });
});
