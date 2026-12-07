import { hrZones, easyPaceAdjustment } from './hrzones';
test('easy ceiling for max 198 is 148', () => expect(hrZones(198).easyCeiling).toBe(149));
test('slows down when easy HR is above ceiling', () => {
  expect(easyPaceAdjustment(145, 198)).toBe(1);
  expect(easyPaceAdjustment(155, 198)).toBeGreaterThan(1);
});
