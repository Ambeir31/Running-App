import { feasibility, realisticTimeMin } from './fitness';
import { profileFor } from './planner';
import { Fitness, Goal, Session, Week } from './types';

export interface Check { id: string; ok: boolean; title: string; detail: string }
export interface Review { checks: Check[]; passed: number; total: number }
export interface PainEntry { date: string; pain: string[] }

const HARD = ['long', 'tempo', 'interval', 'race'];
const DAY = 86400000;
const t = (d: string) => new Date(d + 'T00:00:00Z').getTime();

/**
 * Rule-based "coach check": compares the plan against common training guidelines.
 * This is NOT a human coach: it only verifies that the plan respects well-known rules.
 */
export function reviewPlan(input: { weeks: Week[]; goal: Goal; fitness: Fitness; feedback?: PainEntry[]; sessions?: Session[]; today?: string }): Review {
  const { weeks, goal, fitness } = input;
  const sessions = input.sessions ?? weeks.flatMap((w) => w.sessions);
  const profile = profileFor(goal.distanceKm);
  const checks: Check[] = [];
  const add = (id: string, ok: boolean, title: string, detail: string) => checks.push({ id, ok, title, detail });

  // 1. Enough preparation time.
  add('horizon', weeks.length >= profile.minWeeks, 'Voldoende voorbereidingstijd',
    weeks.length >= profile.minWeeks
      ? `${weeks.length} weken is genoeg voor ${goal.distanceKm >= 40 ? 'een marathon' : 'deze afstand'} (richtlijn: minstens ${profile.minWeeks}).`
      : `Slechts ${weeks.length} weken; voor deze afstand is minstens ${profile.minWeeks} weken aan te raden. Verwacht een voorzichtiger doel.`);

  // 2. Weekly volume ramp ≤ ~10-12% over the recent maximum, and a sensible start.
  const startOk = weeks.length === 0 || weeks[0].targetKm <= Math.max(fitness.weeklyKm * 1.15, 12);
  let worst = 0;
  weeks.forEach((w, i) => {
    if (i === 0 || w.phase === 'taper') return;
    const base = Math.max(...weeks.slice(Math.max(0, i - 3), i).map((x) => x.targetKm));
    if (base > 0) worst = Math.max(worst, w.targetKm / base - 1);
  });
  add('ramp', startOk && worst <= 0.12, 'Geleidelijke opbouw (max ~10% per week)',
    startOk && worst <= 0.12
      ? `Het weekvolume stijgt maximaal ${Math.round(Math.max(0, worst) * 100)}% t.o.v. de voorbije weken.`
      : !startOk ? 'De eerste week ligt te ver boven je huidige weekvolume.' : `Een week stijgt ${Math.round(worst * 100)}%, meer dan de 10-12% richtlijn.`);

  // 3. Recovery weeks: no more than 4 hard-building weeks in a row.
  let streak = 0, maxStreak = 0;
  weeks.forEach((w, i) => {
    const dip = i > 0 && w.targetKm < weeks[i - 1].targetKm * 0.92;
    streak = dip ? 0 : streak + 1;
    maxStreak = Math.max(maxStreak, streak);
  });
  add('recovery', weeks.length < 5 || maxStreak <= 4, 'Herstelweken ingebouwd',
    weeks.length < 5 || maxStreak <= 4 ? 'Minstens elke 4 weken volgt een lichtere herstelweek.' : `${maxStreak} weken na elkaar zonder rustigere week.`);

  // 4. Long run: within the cap, and not more than ~45% of the week unless already proven.
  const longs = weeks.flatMap((w) => w.sessions.filter((s) => s.type === 'long').map((s) => ({ s, w })));
  const maxLong = Math.max(0, ...longs.map((x) => x.s.km));
  const overShare = longs.some(({ s, w }) => s.km > w.targetKm * 0.47 && s.km > fitness.longestRunKm * 1.1);
  add('long', maxLong <= profile.longRunCap && !overShare, 'Lange duurloop in verhouding',
    maxLong <= profile.longRunCap && !overShare
      ? `De langste duurloop is ${maxLong} km (limiet voor deze afstand ${profile.longRunCap} km) en blijft onder ~45% van je week.`
      : 'Een lange duurloop is te lang voor deze afstand of neemt te veel van de week in.');

  // 5. Specific preparation for half and marathon: long run reaches ≥ 60% of race distance.
  if (goal.distanceKm >= 20) {
    const need = Math.min(profile.longRunCap * 0.8, goal.distanceKm * 0.6);
    add('specific', maxLong >= need || weeks.length < profile.minWeeks, 'Specifieke duurloopopbouw',
      maxLong >= need ? `Je bouwt op tot ${maxLong} km (richtlijn ≥ ${Math.round(need)} km).` : `De langste loop (${maxLong} km) blijft onder de richtlijn van ${Math.round(need)} km; meer weken of meer loopdagen helpen.`);
  }

  // 6. Intensity distribution: ≥ ~75% easy (by km).
  const runs = sessions.filter((s) => s.km > 0 && s.type !== 'race');
  const hardKm = runs.filter((s) => s.type === 'tempo' || s.type === 'interval').reduce((a, s) => a + s.km, 0);
  const totKm = runs.reduce((a, s) => a + s.km, 0) || 1;
  add('polar', hardKm / totKm <= 0.25, 'Meeste kilometers rustig',
    `${Math.round((1 - hardKm / totKm) * 100)}% van de kilometers is rustig (richtlijn ≥ 75%).`);

  // 7. Easy runs steered on heart rate (≤ 75% of max HR).
  if (fitness.maxHr) {
    const lim = Math.round(fitness.maxHr * 0.75);
    const bad = runs.filter((s) => (s.type === 'easy' || s.type === 'long') && (s.hrCeiling ?? 0) > lim);
    add('hr', bad.length === 0, 'Rustige lopen op hartslag', bad.length === 0 ? `Rustige en lange duurlopen hebben een plafond van ${lim} bpm (zone 2).` : 'Sommige rustige lopen hebben een te hoog hartslagplafond.');
  }

  // 8. Hard days not back to back; strength not on or before a hard day.
  const hardDays = sessions.filter((s) => HARD.includes(s.type)).map((s) => t(s.date)).sort((a, b) => a - b);
  const backToBack = hardDays.some((d, i) => i > 0 && d - hardDays[i - 1] <= DAY && d !== hardDays[i - 1]);
  add('spacing', !backToBack, 'Zware dagen niet na elkaar', backToBack ? 'Twee zware sessies (lang/tempo/interval/wedstrijd) volgen elkaar op.' : 'Tussen zware sessies zit minstens één rustigere dag.');
  const hardSet = new Set(hardDays);
  const strengthBad = sessions.filter((s) => s.type === 'strength' && (hardSet.has(t(s.date)) || hardSet.has(t(s.date) + DAY)));
  add('strength', strengthBad.length === 0, 'Kracht op slimme dagen', strengthBad.length === 0 ? 'Krachttraining valt nooit op of vlak voor een zware loop.' : `${strengthBad.length}× kracht op of vlak voor een zware loop (bv. na het verplaatsen van een training).`);

  // 9. Taper.
  const taperWeeks = weeks.filter((w) => w.phase === 'taper');
  const peak = Math.max(0, ...weeks.map((w) => w.targetKm));
  const lastKm = weeks.length ? weeks[weeks.length - 1].targetKm : 0;
  const taperOk = weeks.length < profile.minWeeks || (taperWeeks.length >= profile.taperWeeks && lastKm <= peak * 0.65);
  add('taper', taperOk, 'Afbouw voor de wedstrijd', taperOk ? `${profile.taperWeeks} week${profile.taperWeeks > 1 ? 'en' : ''} afbouw; laatste week ${lastKm} km (piek ${peak} km).` : 'De afbouw voor de wedstrijd is te kort of te zwaar.');

  // 10. Feasibility of the target time.
  if (goal.targetTimeMin && fitness.vdot) {
    const real = realisticTimeMin(fitness.vdot, goal.distanceKm, fitness.weeklyKm, fitness.longestRunKm);
    const f = feasibility(goal.targetTimeMin, real);
    add('target', f !== 'unrealistic', 'Streeftijd haalbaar',
      f === 'unrealistic' ? 'De streeftijd ligt ver onder wat je huidige conditie voorspelt. Overweeg een rustiger doel.' : f === 'ambitious' ? 'Ambitieus maar haalbaar als alles goed loopt.' : 'In lijn met je huidige conditie.');
  }

  // 11. Recent pain complaints (last 14 days).
  const today = input.today;
  if (today) {
    const recent = (input.feedback ?? []).filter((f) => f.pain.length > 0 && t(today) - t(f.date) <= 14 * DAY);
    add('pain', recent.length < 2, 'Geen aanhoudende pijntjes', recent.length < 2 ? 'Geen herhaalde pijnmeldingen de laatste 2 weken.' : `${recent.length} pijnmeldingen in 2 weken (${[...new Set(recent.flatMap((f) => f.pain))].join(', ')}). Neem rust en raadpleeg bij twijfel een fysio.`);
  }

  const passed = checks.filter((c) => c.ok).length;
  return { checks, passed, total: checks.length };
}
