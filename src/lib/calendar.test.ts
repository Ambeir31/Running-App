import { monthGrid, shortLabel, weekDays, weekTitle } from './calendar';

describe('calendar helpers', () => {
  it('builds month grids that start on Monday', () => {
    const g = monthGrid('2026-12-10');
    expect(g[0][0]).toBe('2026-11-30');
    expect(g[g.length - 1][6]).toBe('2027-01-03');
    expect(g.flat()).toContain('2026-12-31');
    expect(monthGrid('2027-02-01')).toHaveLength(4); // February 2027 fits in exactly 4 weeks
  });
  it('names weeks and labels sessions briefly', () => {
    expect(weekDays('2026-12-10')[0]).toBe('2026-12-07');
    expect(weekTitle('2026-12-10')).toBe('7–13 dec');
    expect(weekTitle('2026-12-31')).toBe('28 dec – 3 jan');
    expect(shortLabel({ date: '', type: 'long', km: 16, note: '' })).toBe('Lang 16k');
    expect(shortLabel({ date: '', type: 'easy', km: 8, note: '' }, 25)).toBe('Rustig 25′');
  });
});
