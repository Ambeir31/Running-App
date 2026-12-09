import { dataSummary, goalSummary, healthSummary, runDaysSummary, strengthSummary } from './goalSummary';

const avail = { runDays: [0, 1, 2, 3, 4, 5, 6], unavailable: [], maxRunDays: 4, strengthPerWeek: 2 };

describe('goal summaries show only what is chosen', () => {
  test('goal', () => {
    expect(goalSummary({ raceDate: '2027-03-14', distanceKm: 10, targetTimeMin: 50 })).toBe('10 km · 14 mrt · 50:00');
    expect(goalSummary({ raceDate: '2027-03-14', distanceKm: 10 })).toBe('10 km · 14 mrt');
  });
  test('run days mention vacations only when there are some', () => {
    expect(runDaysSummary(avail)).toBe('4× per week');
    expect(runDaysSummary({ ...avail, unavailable: [{ from: '2027-01-01', to: '2027-01-05' }] })).toBe('4× per week · 1 periode vrij');
  });
  test('strength hides the focus when there is none', () => {
    expect(strengthSummary({ ...avail, strengthPerWeek: 0, strengthFocus: ['upper'] })).toBe('Geen');
    expect(strengthSummary({ ...avail, strengthFocus: ['core', 'ankle'] })).toBe('2× per week · Core & heup, Enkels & stabiliteit');
  });
  test('health lists only chosen complaints', () => {
    expect(healthSummary({ level: 'beginner', complaints: ['knee'], medical: false })).toBe('Beginner · Knie');
    expect(healthSummary({ level: 'experienced', complaints: [], medical: false })).toBe('Ervaren · geen klachten');
  });
  test('data', () => { expect(dataSummary(190, 25, 10)).toBe('190 bpm · 25 km/week · langste loop 10 km'); });
});
