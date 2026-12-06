import { buildPlan } from './planner';

const avail = { runDays: [2, 4, 6, 0], unavailable: [{ from: '2027-01-02', to: '2027-01-09' }] };
const plan = buildPlan({ raceDate: '2027-03-21', distanceKm: 42.195 }, { weeklyKm: 30, longestRunKm: 14 }, avail, '2026-12-06');

test('plan reaches the race week', () => {
  const last = plan[plan.length - 1];
  expect(last.phase).toBe('taper');
  expect(new Date(last.start).getTime()).toBeLessThanOrEqual(new Date('2027-03-21').getTime());
});
test('volume rises at most ~10% outside recovery/taper', () => {
  for (let i = 1; i < plan.length; i++) {
    if (plan[i].phase !== 'taper') expect(plan[i].targetKm).toBeLessThanOrEqual(Math.ceil(plan[i - 1].targetKm * 1.11) + 1);
  }
});
test('no sessions on unavailable days', () => {
  const s = plan.flatMap((w) => w.sessions).filter((x) => x.date >= '2027-01-02' && x.date <= '2027-01-09');
  expect(s).toHaveLength(0);
});
test('only chosen weekdays', () => {
  plan.flatMap((w) => w.sessions).forEach((s) => expect(avail.runDays).toContain(new Date(s.date).getUTCDay()));
});
