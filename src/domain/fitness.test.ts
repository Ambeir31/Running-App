import { vdotFromRace, predictTimeMin, trainingPaces, realisticMarathonMin } from './fitness';

const vdot = vdotFromRace(8360, 35.5); // Diest race, 2 dec

test('vdot from Diest race is around 48', () => {
  expect(vdot).toBeGreaterThan(46);
  expect(vdot).toBeLessThan(50);
});
test('prediction round-trips', () => {
  expect(predictTimeMin(vdot, 8360)).toBeCloseTo(35.5, 1);
});
test('paces are ordered and marathon pace is faster than easy', () => {
  const p = trainingPaces(vdot);
  expect(p.easy).toBeGreaterThan(p.marathon);
  expect(p.marathon).toBeGreaterThan(p.tempo);
  expect(p.tempo).toBeGreaterThan(p.interval);
});
test('low mileage makes marathon prediction slower', () => {
  expect(realisticMarathonMin(vdot, 35, 17)).toBeGreaterThan(predictTimeMin(vdot, 42195));
});
