import { applyEdits, cleanAdjust, parseCoachText } from './adjust';
import { applyCoach, undoCoach } from '../state/coach';
import { neutralData } from '../state/profiles';
import { buildPlan } from './planner';
import { fitnessOf } from '../state/profiles';

const today = '2026-12-07';
const base = () => {
  const s = neutralData(today);
  return { ...s, onboarded: true, goal: { ...s.goal, raceDate: '2027-03-28' } };
};

describe('coach adjustments', () => {
  it('reads the block between the markers out of a chat answer', () => {
    const text = 'Uitleg...\nAANPASSINGEN-START\n{"oordeel":"Goed","punten":["ok"],"aanpassingen":{"instellingen":{"loopdagen":5,"kracht":null,"streeftijd":null,"maxHartslag":null,"weekKm":null,"langsteLoop":null},"volume":[],"langeLoopMax":null,"trainingen":[]}}\nAANPASSINGEN-EINDE';
    const r = parseCoachText(text);
    expect(r.answer?.oordeel).toBe('Goed');
    expect(r.answer?.aanpassingen.instellingen.loopdagen).toBe(5);
  });
  it('also accepts a fenced json block and rejects text without a block', () => {
    expect(parseCoachText('```json\n{"aanpassingen":{"langeLoopMax":24}}\n```').answer?.aanpassingen.langeLoopMax).toBe(24);
    expect(parseCoachText('Alles prima zo.').error).toMatch(/Geen aanpassingscode/);
  });
  it('clamps values and drops broken entries', () => {
    const { adjust, dropped } = cleanAdjust({ instellingen: { loopdagen: 12, kracht: -2 }, volume: [{ van: 'x', tot: '2027-01-01', factor: 0.8 }, { van: '2027-01-01', tot: '2027-01-14', factor: 3 }], trainingen: [{ datum: '2027-01-05', actie: 'iets' }, { datum: '2027-01-05', actie: 'schrap' }] });
    expect(adjust.instellingen.loopdagen).toBe(6);
    expect(adjust.instellingen.kracht).toBe(0);
    expect(adjust.volume).toEqual([{ van: '2027-01-01', tot: '2027-01-14', factor: 1.3 }]);
    expect(adjust.trainingen).toHaveLength(1);
    expect(dropped).toBe(2);
  });
  it('applies volume, long-run cap and session edits to the plan', () => {
    const s = base();
    const weeks = buildPlan(s.goal, fitnessOf(s), s.avail, s.planStart);
    const runs = weeks.flatMap((w) => w.sessions).filter((x) => x.type === 'easy');
    const target = runs[3];
    const longMax = 6;
    const { weeks: out, unmatched } = applyEdits(weeks, {
      volume: [{ van: weeks[1].start, tot: weeks[1].start, factor: 0.5 }], langeLoopMax: longMax,
      trainingen: [
        { datum: target.date, type: 'easy', actie: 'wijzig', km: 3, minuten: null, nieuwType: null, naar: null, notitie: 'rustig aan' },
        { datum: '2027-01-01', type: 'interval', actie: 'schrap', km: null, minuten: null, nieuwType: null, naar: null, notitie: null },
      ],
    });
    const all = out.flatMap((w) => w.sessions);
    expect(all.filter((x) => x.type === 'long').every((x) => x.km <= longMax)).toBe(true);
    const t = all.find((x) => x.date === target.date && x.type === 'easy')!;
    expect(t.km).toBe(3);
    expect(t.note).toMatch(/Coach: rustig aan/);
    expect(unmatched.length).toBeLessThanOrEqual(1);
  });
  it('applies settings + edits to a profile and can undo them', () => {
    const s = base();
    const weeks = buildPlan(s.goal, fitnessOf(s), s.avail, s.planStart);
    const first = weeks[0].sessions.find((x) => x.type !== 'strength')!;
    const { next, result } = applyCoach(s, {
      oordeel: 'Iets te zwaar', punten: ['minder volume'],
      aanpassingen: { instellingen: { loopdagen: 3, kracht: 1, streeftijd: '52:00', maxHartslag: null, weekKm: null, langsteLoop: null }, volume: [], langeLoopMax: null,
        trainingen: [{ datum: first.date, type: first.type, actie: 'verplaats', km: null, minuten: null, nieuwType: null, naar: '2026-12-31', notitie: null }] },
    }, today);
    expect(next.avail.maxRunDays).toBe(3);
    expect(next.avail.strengthPerWeek).toBe(1);
    expect(next.goal.targetTimeMin).toBe(52);
    expect(result.lines.join('\n')).toMatch(/Loopdagen: 4 → 3/);
    expect(result.undo).toBeDefined();
    const back = undoCoach(next);
    expect(back.avail.maxRunDays).toBe(s.avail.maxRunDays);
    expect(back.goal.targetTimeMin).toBe(s.goal.targetTimeMin);
    expect(back.moves).toEqual(s.moves);
  });
});
