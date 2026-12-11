import { feasibility, realisticTimeMin } from './fitness';
import { profileFor } from './planner';
import { effortKm, taperWeeksFor } from './programs';
import { Fitness, Goal, Session, Week } from './types';

export interface Check { id: string; ok: boolean; title: string; detail: string; source: string }
export interface Review { checks: Check[]; passed: number; total: number }
export interface PainEntry { date: string; pain: string[] }

/** Where each rule comes from (short, shown in the app). */
export const SOURCES: Record<string, string> = {
  horizon: 'Gangbare schema\'s: 5 km 6-8 weken, 10 km 8-10, halve marathon 10-12, marathon 12-20 weken (Hal Higdon, Daniels); vanaf nul eerst Start to Run (9-12 weken).',
  start: 'Start to Run volgt NHS Couch to 5K en Start2Run: 3× per week, rustdag ertussen, wandelpauzes worden geleidelijk korter.',
  ramp: 'Conventie ~10%/week. Onderzoek (Groningen 2008; Damsted 2018 review) vindt geen harde grens, wel risico bij plotse sprongen.',
  recovery: 'Herstelweek om de 3-4 weken (algemene praktijk, o.a. TrainingPeaks-planbeschrijvingen).',
  long: 'Lange loop ≤ 3 uur (TrainingPeaks-plannen); Daniels: 25-30% van de week of 150 min bij hoog volume, Higdon-novice gebruikt ~40-50%. Maximum per afstand: 5 km ±14, 10 km ±18, halve ±24, marathon ±32 km.',
  longjump: 'Lange loop groeit 1-2 mijl per week (Higdon-stijl); sprongen > ~10% op één sessie verhogen blessurerisico (Malisoux/Nielsen-cohort).',
  longtime: 'Lange loop ≤ 3 uur: daarboven weegt blessurerisico zwaarder dan het aerobe voordeel (TrainingPeaks).',
  specific: 'Halve marathon: lange loop tot ±16-19 km (Higdon Half Novice: 10 mijl); marathon: tot 20 mijl (32 km) in de meeste Higdon-schema\'s.',
  polar: 'Ongeveer 80% rustig / 20% hard bij duursporters (Seiler & Tønnessen 2009; Stöggl & Sperlich 2014/2015).',
  hr: 'Rustig = zone 2, ~60-75% van je maximale hartslag (Garmin/ACSM-zones).',
  base: 'Eerst enkele weken rustig volume + steigerungen voor je snelle sessies start (algemene praktijk; Daniels fase I).',
  spacing: 'Zware dagen scheiden met herstel (Daniels, Pfitzinger).',
  strength: 'Krachttraining niet op/voor een zware loopdag (algemene praktijk).',
  taper: 'Afbouw ≤ 21 dagen met 41-60% minder volume, intensiteit en frequentie behouden (Bosquet 2007; meta-analyse 2023).',
  longgap: 'Elke opbouwweek heeft een lange loop; een gat veroorzaakt later een sprong (Higdon-stijl progressie).',
  legstrength: 'Beenkracht minstens 3 dagen voor de lange loop en niet vlak voor een snelle sessie (algemene praktijk).',
  hrmp: 'Op wedstrijdtempo ligt de hartslag hoger dan het rustige plafond; zones gelden per soort training.',
  taperkeep: 'Tijdens de afbouw intensiteit en loopfrequentie behouden (Bosquet 2007).',
  target: 'Voorspelling via VDOT (Daniels/Gilbert) met afslag bij weinig volume.',
  pain: 'Aanhoudende pijn: rust en laat het nakijken (sportarts/fysio).',
};
const HARD = ['long', 'tempo', 'interval', 'race'];
const DAY = 86400000;
const t = (d: string) => new Date(d + 'T00:00:00Z').getTime();

/**
 * Rule-based "coach check": compares the plan against common training guidelines.
 * This is NOT a human coach: it only verifies that the plan respects well-known rules.
 */
export function reviewPlan(input: { weeks: Week[]; goal: Goal; fitness: Fitness; feedback?: PainEntry[]; sessions?: Session[]; today?: string; maxRunDays?: number }): Review {
  const { weeks, goal, fitness } = input;
  const sessions = input.sessions ?? weeks.flatMap((w) => w.sessions);
  const ek = effortKm(goal);
  const profile = { ...profileFor(ek, input.maxRunDays ?? 7), taperWeeks: taperWeeksFor(goal.distanceKm) };
  const startWeeks = weeks.filter((w) => w.phase === 'start');
  const dweeks = weeks.filter((w) => w.phase !== 'start');
  const startGoal = goal.kind === 'start';
  const checks: Check[] = [];
  const add = (id: string, ok: boolean, title: string, detail: string) => checks.push({ id, ok, title, detail, source: SOURCES[id] ?? '' });

  // 1. Enough preparation time.
  const needW = startGoal ? startWeeks.length : profile.minWeeks;
  const haveW = startGoal ? weeks.length : dweeks.length;
  add('horizon', haveW >= needW, 'Voldoende voorbereidingstijd',
    haveW >= needW
      ? `${haveW} weken${startWeeks.length && !startGoal ? ' na Start to Run' : ''} is genoeg voor deze afstand (richtlijn: minstens ${needW}).`
      : `Slechts ${haveW} weken${startWeeks.length ? ' na Start to Run' : ''}; voor deze afstand is minstens ${needW} weken aan te raden. Verwacht een voorzichtiger doel.`);

  // 1b. Start to Run: max 3 sessions a week, with a rest day between, sessions ≤ 45 min.
  if (startWeeks.length) {
    const rw = startWeeks.flatMap((w) => w.sessions.filter((x) => x.type === 'runwalk'));
    const close = rw.some((x, i) => i > 0 && t(x.date) - t(rw[i - 1].date) < 2 * DAY);
    const tooMany = startWeeks.some((w) => w.sessions.filter((x) => x.type === 'runwalk').length > 3);
    const ok = !close && !tooMany && rw.every((x) => (x.minutes ?? 0) <= 45);
    add('start', ok, 'Start to Run met rustdagen', ok ? `${startWeeks.length} weken lopen en wandelen, maximaal 3× per week met telkens een rustdag ertussen.` : 'Start to Run-sessies volgen elkaar te snel op of zijn te lang.');
  }

  // 2. Weekly volume ramp ≤ ~10-12% over the recent maximum, and a sensible start.
  const startOk = dweeks.length === 0 || startWeeks.length > 0 || dweeks[0].targetKm <= Math.max(fitness.weeklyKm * 1.15, 12);
  let worst = 0;
  dweeks.forEach((w, i) => {
    if (i === 0 || w.phase === 'taper') return;
    const base = Math.max(...dweeks.slice(Math.max(0, i - 4), i).map((x) => x.targetKm));
    // 1 km slack: at low volumes rounding alone is ~10%.
    if (base > 0) worst = Math.max(worst, (w.targetKm - 1) / base - 1);
  });
  add('ramp', startOk && worst <= 0.15, 'Geleidelijke opbouw (max ~10% per week)',
    startOk && worst <= 0.15
      ? `Het weekvolume stijgt maximaal ${Math.round(Math.max(0, worst) * 100)}% t.o.v. de voorbije weken.`
      : !startOk ? 'De eerste week ligt te ver boven je huidige weekvolume.' : `Een week stijgt ${Math.round(worst * 100)}%, meer dan de gangbare 10-15%.`);

  // 3. Recovery weeks: no more than 4 hard-building weeks in a row.
  let streak = 0, maxStreak = 0;
  dweeks.forEach((w, i) => {
    const dip = i > 0 && w.targetKm < dweeks[i - 1].targetKm * 0.92;
    streak = dip ? 0 : streak + 1;
    maxStreak = Math.max(maxStreak, streak);
  });
  add('recovery', dweeks.length < 5 || maxStreak <= 4, 'Herstelweken ingebouwd',
    dweeks.length < 5 || maxStreak <= 4 ? 'Minstens elke 4 weken volgt een lichtere herstelweek.' : `${maxStreak} weken na elkaar zonder rustigere week.`);

  // 4. Long run: within the cap, and not more than ~45% of the week unless already proven.
  const longs = weeks.flatMap((w) => w.sessions.filter((s) => s.type === 'long').map((s) => ({ s, w })));
  const maxLong = Math.max(0, ...longs.map((x) => x.s.km));
  const days = input.maxRunDays ?? 7;
  const shareLim = days <= 2 ? 0.67 : days === 3 ? 0.53 : Math.max(0.47, profile.longShare + 0.02);
  const overShare = longs.some(({ s, w }) => s.km > w.targetKm * shareLim + 1 && s.km > fitness.longestRunKm * 1.1);
  add('long', maxLong <= profile.longRunCap && !overShare, 'Lange duurloop in verhouding',
    maxLong <= profile.longRunCap && !overShare
      ? `De langste duurloop is ${maxLong} km (limiet voor deze afstand ${profile.longRunCap} km) en blijft in verhouding tot je weekvolume.`
      : 'Een lange duurloop is te lang voor deze afstand of neemt te veel van de week in.');

  // 4b. Long run: duration ≤ 3 h and no sudden jumps (≤ ~3 km above the longest run of the previous 4 weeks).
  const lng = longs.map((x) => ({ ...x, min: x.s.km * (x.s.paceRange ? (x.s.paceRange[0] + x.s.paceRange[1]) / 2 : 6) }));
  const maxMin = Math.max(0, ...lng.map((x) => x.min));
  add('longtime', maxMin <= 180, 'Lange loop hoogstens 3 uur', maxMin <= 180 ? `De langste loop duurt ongeveer ${Math.round(maxMin)} min (max 180).` : `De langste loop duurt ongeveer ${Math.round(maxMin)} min; boven 3 uur weegt het risico zwaarder dan het voordeel.`);
  let worstJump = 0;
  longs.forEach((x, i) => {
    const prev = [fitness.longestRunKm, ...startWeeks.flatMap((w) => w.sessions.map((y) => y.km)), ...longs.slice(Math.max(0, i - 4), i).map((y) => y.s.km)];
    worstJump = Math.max(worstJump, x.s.km - Math.max(...prev));
  });
  add('longjump', worstJump <= 3, 'Lange loop groeit geleidelijk', worstJump <= 3 ? `Een lange loop is hoogstens ${Math.max(0, Math.round(worstJump))} km langer dan de langste van de voorbije weken.` : `Een lange loop is ${Math.round(worstJump)} km langer dan de voorbije weken: te grote sprong.`);

  // 4c. Foundation weeks without quality sessions.
  const earlyQuality = dweeks.slice(0, 3).some((w) => w.sessions.some((x) => x.type === 'tempo' || x.type === 'interval'));
  if (!startGoal) add('base', !earlyQuality || dweeks.length < 6, 'Eerst een basis, dan snelle sessies', earlyQuality ? 'Er staan al tempo/intervallen in de eerste weken.' : 'De eerste weken zijn rustig volume met steigerungen; snelle sessies volgen daarna.');

  // 4d. No week without a long run during build/peak (outside side-race weeks).
  const sideWeek = (w: Week) => w.sessions.some((x) => x.type === 'race' && x.date !== goal.raceDate);
  const prevSide = (i: number) => i > 0 && sideWeek(weeks[i - 1]);
  const gaps = weeks.filter((w, i) => w.phase !== 'taper' && w.phase !== 'start' && i > 0 && !sideWeek(w) && !prevSide(i) && w.sessions.filter((x) => x.km > 0 && x.type !== 'race').length >= 3 && !w.sessions.some((x) => x.type === 'long'));
  add('longgap', gaps.length === 0, 'Elke week een lange loop', gaps.length === 0 ? 'Er is geen opbouw- of piekweek zonder lange loop (buiten wedstrijdweken).' : `${gaps.length} week(en) zonder lange loop; dat veroorzaakt later een te grote sprong.`);

  // 4e. Leg strength not within 2 days before a long or quality run.
  const longDays = new Set(sessions.filter((x) => x.type === 'long').map((x) => t(x.date)));
  const sharpDays = new Set(sessions.filter((x) => x.type === 'tempo' || x.type === 'interval' || x.type === 'race').map((x) => t(x.date)));
  const legBad = sessions.filter((x) => x.type === 'strength' && x.note.includes('benen') && (longDays.has(t(x.date) + DAY) || longDays.has(t(x.date) + 2 * DAY) || sharpDays.has(t(x.date) + DAY)));
  add('legstrength', legBad.length === 0, 'Beenkracht ruim voor zware loop', legBad.length === 0 ? 'Beenkracht staat minstens 3 dagen voor een lange loop en niet de dag voor een snelle sessie.' : `${legBad.length}× beenkracht te kort voor een lange of snelle loop.`);

  // 4f. Race-pace work mentions the heart-rate margin.
  const mpSessions = sessions.filter((x) => x.type === 'long' && x.note.includes('wedstrijdtempo'));
  if (mpSessions.length > 0) add('hrmp', mpSessions.every((x) => x.note.includes('hartslag') || x.note.includes('beheerst')), 'Hartslagmarge bij wedstrijdtempo', 'Bij lopen op wedstrijdtempo staat welke hogere hartslag daar normaal is naast het rustige plafond.');

  // 5. Specific preparation for half and marathon: long run reaches ≥ 60% of race distance.
  if (goal.distanceKm >= 20) {
    // Hansons: 16 mi (26 km) is enough for a marathon; slow runners are limited to ~3 h.
    const pace = longs.length ? Math.max(...longs.map((x) => (x.s.paceRange ? (x.s.paceRange[0] + x.s.paceRange[1]) / 2 : 6))) : 6;
    const need = Math.min(profile.longRunCap * 0.8, goal.distanceKm * 0.55, 165 / pace) * (fitness.careful ? 0.9 : 1);
    add('specific', maxLong >= need || dweeks.length < profile.minWeeks, 'Specifieke duurloopopbouw',
      maxLong >= need ? `Je bouwt op tot ${maxLong} km (richtlijn ≥ ${Math.round(need)} km).` : `De langste loop (${maxLong} km) blijft onder de richtlijn van ${Math.round(need)} km; meer weken of meer loopdagen helpen.`);
  }

  // 6. Intensity distribution: ≥ ~75% easy (by km).
  const runs = sessions.filter((s) => s.km > 0 && s.type !== 'race' && s.type !== 'runwalk');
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
  const taperOk = startGoal || dweeks.length < profile.minWeeks || (taperWeeks.length >= profile.taperWeeks && lastKm <= peak * 0.65);
  add('taper', taperOk, 'Afbouw voor de wedstrijd', taperOk ? `${profile.taperWeeks} week${profile.taperWeeks > 1 ? 'en' : ''} afbouw; laatste week ${lastKm} km (piek ${peak} km).` : 'De afbouw voor de wedstrijd is te kort of te zwaar.');

  // 9b. Taper keeps frequency (run days) like the weeks before.
  if (taperWeeks.length > 1 && dweeks.length >= profile.minWeeks) {
    const cnt = (w: Week) => w.sessions.filter((x) => x.km > 0 && x.type !== 'strength' && x.type !== 'race').length;
    const before = weeks.filter((w) => w.phase !== 'taper').slice(-2).map(cnt);
    const inTaper = taperWeeks.slice(0, -1).map(cnt);
    const ok = inTaper.every((c) => c >= Math.min(...before) - 0);
    add('taperkeep', ok, 'Loopfrequentie blijft in de afbouw', ok ? 'In de afbouw loop je even vaak, maar korter.' : 'In de afbouw vallen loopdagen weg; behoud de frequentie en verkort de sessies.');
  }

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
