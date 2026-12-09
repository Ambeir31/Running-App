import { Availability, Fitness, Goal, Session, Week } from './types';
import { fmtPace, predictTimeMin, trainingPaces } from './fitness';
import { hrZones } from './hrzones';
import { routinesFor } from './strength';

const DAY = 86400000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const parse = (s: string) => new Date(s + 'T00:00:00Z');
const mondayOf = (d: Date) => new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY);

const unavailable = (d: Date, a: Availability) => a.unavailable.some((r) => iso(d) >= r.from && iso(d) <= r.to);

/** Pick `n` days from the list, spread out as evenly as possible (keeps first and last). */
function spread<T>(items: T[], n: number): T[] {
  if (items.length <= n) return items;
  if (n <= 1) return [items[items.length - 1]];
  const out: T[] = [];
  for (let i = 0; i < n; i++) out.push(items[Math.round((i * (items.length - 1)) / (n - 1))]);
  return out;
}

/** Run days of a week: evenly spread; with only two, one mid-week and one at the end so the hard days are far apart. */
function spreadRuns<T>(items: T[], n: number): T[] {
  if (n === 2 && items.length > 2) return [items[Math.floor((items.length - 1) * 0.4)], items[items.length - 1]];
  return spread(items, n);
}

export interface Profile { taperWeeks: number; longRunCap: number; peakKmCap: number; minWeeks: number; longShare: number }

/** Training profile by race distance (km) and number of run days per week (fewer days = lower sensible peak). */
export function profileFor(distanceKm: number, runDays = 7): Profile {
  const f = runDays >= 6 ? 1 : runDays === 5 ? 0.85 : runDays === 4 ? 0.725 : runDays === 3 ? 0.6 : 0.45;
  const base = distanceKm <= 7 ? { taperWeeks: 1, longRunCap: 14, peakKmCap: 45, minWeeks: 6 }
    : distanceKm <= 12 ? { taperWeeks: 1, longRunCap: 18, peakKmCap: 55, minWeeks: 8 }
    : distanceKm <= 25 ? { taperWeeks: 2, longRunCap: 24, peakKmCap: 65, minWeeks: 10 }
    : { taperWeeks: 3, longRunCap: 32, peakKmCap: 80, minWeeks: 12 };
  // With 5+ run days the long run takes a smaller share of the week (the fifth day is a short easy run).
  return { ...base, longShare: runDays >= 5 ? 0.36 : runDays <= 2 ? 0.6 : 0.45, peakKmCap: Math.round(base.peakKmCap * f), longRunCap: distanceKm > 25 && runDays <= 4 ? 26 : base.longRunCap };
}

/** Share of peak volume in a taper week; `weeksLeft` counts the race week as 1. */
function taperFactor(weeksLeft: number): number {
  return weeksLeft >= 3 ? 0.75 : weeksLeft === 2 ? 0.6 : 0.4;
}

type Paces = ReturnType<typeof trainingPaces>;

export function buildPlan(goal: Goal, fitness: Fitness, avail: Availability, today: string): Week[] {
  const race = parse(goal.raceDate);
  const first = mondayOf(parse(today));
  const start = parse(today);
  const totalWeeks = Math.max(1, Math.ceil((race.getTime() - first.getTime()) / (7 * DAY)));
  const profile = profileFor(goal.distanceKm, avail.maxRunDays ?? 5);
  const careful = !!fitness.careful;
  const foundation = careful ? 4 : 3;
  const peakKm = Math.max(fitness.weeklyKm, Math.min(profile.peakKmCap * (careful ? 0.85 : 1), fitness.weeklyKm * 1.8));
  const buildWeeks = Math.max(1, totalWeeks - profile.taperWeeks - 1);
  const sideRaces = [...(goal.sideRaces ?? []), { date: goal.raceDate, name: goal.name ?? 'Doelwedstrijd', km: goal.distanceKm, priority: 'B' as const }];
  const sideSet = new Map(sideRaces.map((r) => [r.date, r]));
  const sides = sideRaces.filter((r) => r.date !== goal.raceDate);
  const sideDates = sides.map((r) => parse(r.date));
  const nearSide = (d: Date, before: number, after: number) => sideDates.some((r) => d.getTime() >= r.getTime() - before * DAY && d.getTime() <= r.getTime() + after * DAY);

  const paces = fitness.vdot ? trainingPaces(fitness.vdot) : undefined;
  const hr = fitness.maxHr ? hrZones(fitness.maxHr) : undefined;
  // Race pace used for pace work: the target time if set, otherwise what the fitness predicts.
  const goalPace = goal.targetTimeMin ? goal.targetTimeMin / goal.distanceKm : fitness.vdot ? predictTimeMin(fitness.vdot, goal.distanceKm * 1000) / goal.distanceKm : undefined;
  const weeks: Week[] = [];
  let km = Math.max(fitness.weeklyKm, 10);
  let strengthIdx = 0;
  let lastFullLong = fitness.longestRunKm;
  let peakLong = fitness.longestRunKm;
  let prevRaceLast = false;
  let qCount = 0;

  for (let i = 0; i < totalWeeks; i++) {
    const wStart = new Date(first.getTime() + i * 7 * DAY);
    const wEnd = new Date(wStart.getTime() + 6 * DAY);
    const weeksLeft = totalWeeks - i;
    const phase: Week['phase'] =
      weeksLeft <= profile.taperWeeks ? 'taper' : weeksLeft <= profile.taperWeeks + 3 ? 'peak' : i < totalWeeks / 3 ? 'base' : 'build';

    const raceInWeek = sideDates.some((r) => r >= wStart && r <= wEnd);
    const raceLastWeek = sideDates.some((r) => r.getTime() + 7 * DAY >= wStart.getTime() && r < wStart);
    const returnWeek = prevRaceLast && !raceInWeek && !raceLastWeek;
    prevRaceLast = raceLastWeek;
    const recovery = (i + 1) % 4 === 0 && phase !== 'taper';
    // Volume grows ~10% per week; it pauses around side races and in the week back after them.
    if (i > 0 && !recovery && !raceInWeek && !raceLastWeek && !returnWeek && phase !== 'taper') km = Math.min(peakKm, km * 1.1);
    const planned = phase === 'taper' ? peakKm * taperFactor(weeksLeft) : recovery ? km * 0.8 : km;
    // The side race counts as (part of) this week's volume: race week 85%, week after 75%, week back 92%.
    const weekKm = planned * (raceInWeek ? 0.85 : raceLastWeek ? 0.75 : returnWeek ? 0.92 : 1);
    const raceKmThisWeek = sides.filter((r) => parse(r.date) >= wStart && parse(r.date) <= wEnd).reduce((a, r) => a + r.km, 0);
    const trainKm = Math.max(raceInWeek ? 6 : 0, weekKm - raceKmThisWeek);

    const week = Array.from({ length: 7 }, (_, o) => new Date(wStart.getTime() + o * DAY)).filter(
      (d) => d >= start && d <= race && !unavailable(d, avail)
    );
    const finalWeek = weeksLeft === 1;
    const isBlockedForRun = (d: Date) => nearSide(d, 2, 1);

    const sessions: Session[] = [];
    week.forEach((d) => {
      const r = sideSet.get(iso(d));
      if (r) {
        const main = iso(d) === goal.raceDate;
        const advice = !main && r.km >= 10 ? '. Loop op gevoel (inspanning 6-7 op 10), wandel steile klimmen en rem bergaf soepel: veel excentrische belasting' : '';
        sessions.push({ date: iso(d), type: 'race', km: r.km, note: `${r.name} (${main ? 'A' : r.priority}-wedstrijd)${advice}` });
      }
    });

    const raceDays = new Set(sessions.map((s) => s.date));
    const runCandidates = week.filter((d) => avail.runDays.includes(d.getUTCDay()) && !raceDays.has(iso(d)) && !isBlockedForRun(d));
    if (finalWeek) {
      sessions.push(...finalWeekRuns(runCandidates, race, trainKm, paces, hr, goalPace, avail.maxRunDays ?? 5));
    } else {
      const runDays = spreadRuns(runCandidates, avail.maxRunDays ?? 5);
      const longBase = Math.max(fitness.longestRunKm, 0);
      sessions.push(...distribute({
        days: runDays, km: trainKm, phase, f: fitness, idx: i, weeksLeft, noQuality: raceInWeek || raceLastWeek, noLong: raceInWeek,
        paces, hr, profile, progress: i / buildWeeks, careful, foundation, recovery, returnWeek, goalPace, goalKm: goal.distanceKm, qIndex: qCount,
        longCap: returnWeek ? Math.min(lastFullLong, longBase * 0.95 + 0.001) : phase === 'taper' ? peakLong * (weeksLeft >= 3 ? 0.72 : weeksLeft === 2 ? 0.52 : 0.4) : Infinity,
      }));
      if (sessions.some((x) => (x.type === 'tempo' || x.type === 'interval') && !x.note.startsWith('Test'))) qCount++;
      const long = sessions.find((s) => s.type === 'long');
      if (long && !recovery && !raceLastWeek && !returnWeek) lastFullLong = long.km;
      if (long && phase !== 'taper') peakLong = Math.max(peakLong, long.km);
    }

    // Strength: on rest days where possible; never on/before a hard run, never the last 3 days before the race;
    // no leg work in the 2 weeks before the race nor around side races.
    const hardDates = new Set(sessions.filter((s) => ['long', 'tempo', 'interval', 'race'].includes(s.type)).map((s) => s.date));
    const runDates = new Set(sessions.filter((s) => s.km > 0).map((s) => s.date));
    const dayAfter = (d: Date) => iso(new Date(d.getTime() + DAY));
    const strengthOk = week.filter((d) => !hardDates.has(iso(d)) && !hardDates.has(dayAfter(d)) && !nearSide(d, 1, 0) && !(d.getTime() >= race.getTime() - 3 * DAY));
    const rest = strengthOk.filter((d) => !runDates.has(iso(d)));
    const perWeek = Math.max(0, avail.strengthPerWeek ?? 2);
    const nStrength = phase === 'taper' ? Math.min(1, perWeek) : perWeek;
    const routines = routinesFor(avail.strengthFocus);
    const pool = rest.length >= nStrength ? rest : [...strengthOk.filter((d) => runDates.has(iso(d)) && !rest.includes(d)), ...rest].sort((a, b) => a.getTime() - b.getTime());
    (nStrength > 0 ? spread(pool, nStrength) : []).forEach((d) => {
      const at = (o: number) => iso(new Date(d.getTime() + o * DAY));
      const typesOn = (day: string) => sessions.filter((x) => x.date === day).map((x) => x.type);
      const hardSoon = [1, 2].some((o) => typesOn(at(o)).includes('long')) || typesOn(at(1)).some((t) => t === 'tempo' || t === 'interval' || t === 'race');
      const lightOnly = d.getTime() >= race.getTime() - 14 * DAY || nearSide(d, 3, 3) || hardSoon;
      let idx = strengthIdx++;
      // Light-only moments skip leg work: take the next routine without it (none left = no session).
      if (lightOnly) { let t = 0; while (t++ < routines.length && routines[idx % routines.length].legs) idx++; }
      const rt = routines[idx % routines.length];
      if (lightOnly && rt.legs) return;
      sessions.push({ date: iso(d), type: 'strength', km: 0, note: rt.name, exercises: rt.exercises });
    });

    sessions.sort((a, b) => a.date.localeCompare(b.date));
    const runKm = sessions.filter((s) => s.type !== 'strength' && s.date !== goal.raceDate).reduce((a, s) => a + s.km, 0);
    weeks.push({ start: iso(wStart), phase, targetKm: Math.round(runKm), sessions });
  }

  const last = weeks[weeks.length - 1];
  if (last && !last.sessions.some((s) => s.date === goal.raceDate)) {
    last.sessions.push({ date: goal.raceDate, type: 'race', km: goal.distanceKm, note: `${goal.name ?? 'Doelwedstrijd'} (A-wedstrijd)` });
  }
  return weeks;
}

/** Race week: short runs, a few reps at race pace, and a short shakeout the day before. No long run. */
function finalWeekRuns(cands: Date[], race: Date, km: number, paces: Paces | undefined, hr: ReturnType<typeof hrZones> | undefined, goalPace: number | undefined, maxDays: number): Session[] {
  const byOffset = [6, 4, 2, 1].map((o) => cands.find((d) => Math.round((race.getTime() - d.getTime()) / DAY) === o)).filter((d): d is Date => !!d);
  const days = (byOffset.length >= 3 ? byOffset : spread(cands, maxDays)).slice(-Math.min(4, maxDays));
  if (days.length === 0) return [];
  const w = [3, 3, 2, 1.5].slice(4 - days.length);
  const tot = w.reduce((a, b) => a + b, 0);
  const easyRange: [number, number] | undefined = paces ? [paces.easy, paces.easy * 1.1] : undefined;
  return days.map((d, k) => {
    const kmK = Math.max(3, Math.round((km * w[k]) / tot));
    const lastDay = k === days.length - 1;
    const note = lastDay ? 'Shakeout + 4 steigerungen (korte versnellingen)' : k === 1 && goalPace ? `Rustig + 4×1 min op wedstrijdtempo (${fmtPace(goalPace)}/km), 2 min rustig tussen` : 'Rustige duurloop';
    return { date: iso(d), type: 'easy' as const, km: kmK, note, paceRange: easyRange, hrCeiling: hr?.easyCeiling };
  });
}

interface Ctx {
  days: Date[]; km: number; phase: Week['phase']; f: Fitness; idx: number; weeksLeft: number; noQuality: boolean; noLong: boolean;
  paces: Paces | undefined; hr: ReturnType<typeof hrZones> | undefined; profile: Profile; progress: number; recovery: boolean;
  returnWeek: boolean; goalPace: number | undefined; goalKm: number; longCap: number; qIndex: number; careful: boolean; foundation: number;
}

/** A defined quality session: warm-up, main set with pace and recovery, cool-down. */
function qualitySession(kind: 'tempo' | 'interval' | 'fartlek', km: number, paces: Paces | undefined, progress = 0, hrRange = '166-174'): { note: string; pace?: [number, number]; type: 'tempo' | 'interval' } {
  const wc = km >= 11 ? 2 : 1.5;
  const main = Math.max(2, km - 2 * wc);
  const fmt = (m?: number) => (m ? `${fmtPace(m)}/km` : 'tempo naar gevoel');
  if (kind === 'interval') {
    const reps = Math.max(3, Math.min(6, Math.floor(main / 1.25)));
    return { type: 'interval', pace: paces ? [paces.interval, paces.interval * 1.03] : undefined, note: `${wc} km inlopen · ${reps}× 1000 m op ${fmt(paces?.interval)}, 2 min rustig jog tussen · ${wc} km uitlopen (piste aanbevolen)` };
  }
  if (kind === 'fartlek') {
    return { type: 'tempo', pace: paces ? [paces.tempo, paces.tempo * 1.04] : undefined, note: `${wc} km inlopen · 6× 2 min vlot (${fmt(paces?.tempo)}) / 2 min rustig · ${wc} km uitlopen (speels, geen piste nodig)` };
  }
  // Progression: 2 blocks first, 3 shorter-rest blocks later in the build (e.g. 3×3 km -> 3×4 km as the session grows).
  const blocks = main >= 7.5 && progress >= 0.45 ? 3 : main >= 6 ? 2 : 1;
  const b = Math.round((main / blocks) * 2) / 2;
  return { type: 'tempo', pace: paces ? [paces.tempo, paces.tempo * 1.03] : undefined, note: `${wc} km inlopen · ${blocks}× ${b} km op ${fmt(paces?.tempo)} (hartslag ±${hrRange} bpm, op gevoel)${blocks > 1 ? ', 2 min rustig tussen de blokken' : ''} · ${wc} km uitlopen` };
}

function distribute(c: Ctx): Session[] {
  const { days, km, phase, f, idx, paces, hr, profile } = c;
  if (days.length === 0) return [];
  const sessions: Session[] = [];
  // The long run grows towards ~90% of the cap by the end of the build; at most the profile's share of the week.
  const longTarget = f.longestRunKm + (profile.longRunCap - f.longestRunKm) * Math.min(1, c.progress);
  const rawLong = Math.max(f.longestRunKm, km * 0.35, longTarget) * (c.recovery ? 0.75 : 1);
  const longKm = c.noLong || days.length < 2 ? 0 : Math.min(profile.longRunCap, km * profile.longShare, rawLong, c.longCap);
  // Quality work starts after 3 foundation weeks (easy + strides) and continues, shorter, in the taper.
  const testWeek = c.goalKm >= 21 && c.weeksLeft === profile.taperWeeks + 6 && !c.recovery && !c.noQuality;
  // With only two run days, the short run is a quality run every other week.
  const quality = !c.noQuality && days.length >= 2 && (days.length >= 3 || idx % 2 === 0) && idx >= c.foundation;
  const strides = !quality && !c.noQuality && idx < c.foundation && days.length >= 2 && phase !== 'taper';
  const hasLong = longKm > 0;
  const last = days[days.length - 1];
  const n = hasLong ? days.length - 1 : days.length;
  const remaining = Math.max(0, km - longKm);
  const easyRange: [number, number] | undefined = paces ? [paces.easy, paces.easy * 1.1] : undefined;
  const easyHr = hr?.easyCeiling;
  const qKind: 'tempo' | 'interval' | 'fartlek' = c.returnWeek || (c.careful && phase !== 'peak' && phase !== 'taper' && c.qIndex % 2 === 1) ? 'fartlek' : phase === 'peak' || phase === 'taper' ? 'tempo' : c.qIndex % 2 === 1 ? 'interval' : 'tempo';

  days.forEach((d, k) => {
    if (hasLong && d === last) {
      const mpWindow = !testWeek && c.goalKm >= 21 && c.goalPace && c.weeksLeft > profile.taperWeeks && c.weeksLeft <= profile.taperWeeks + 7 && longKm >= 16 && !c.returnWeek;
      const mp = mpWindow ? Math.min(c.recovery ? 8 : 14, Math.max(6, Math.round(longKm * 0.4))) : 0;
      let note = mp ? `Lange duurloop: rustig, de laatste ${mp} km op wedstrijdtempo (${fmtPace(c.goalPace as number)}/km; hartslag 150-165 bpm is daar normaal, de limiet van ${easyHr ?? 149} geldt voor het rustige deel)` : 'Rustige lange duurloop';
      if (longKm >= 18 && easyHr && !mp) note += `. Hartslag mag in het laatste derde licht oplopen (tot ~${easyHr + 6} bpm, cardiale drift)`;
      if (longKm >= 20) note += '. Oefen je wedstrijdbrandstof: 60 g koolhydraten per uur';
      sessions.push({ date: iso(d), type: 'long', km: Math.round(longKm), note, paceRange: easyRange, hrCeiling: easyHr });
    } else if (quality && k === Math.floor(n / 2)) {
      if (testWeek) {
        sessions.push({ date: iso(d), type: 'tempo', km: 9, note: 'Test: 5 km-tijdrit (2 km inlopen, 5 km vol maar gecontroleerd, 2 km uitlopen). Richtlijn (Daniels/Riegel): marathontempo ≈ je 5 km-tempo + 30 tot 40 s/km (bv. 22:00 op 5 km = 4:24/km → ±4:55-5:05/km voor een goed getrainde loper; met weinig volume eerder het trage einde). Ligt dat ver van je doeltempo, pas je doeltempo aan.', paceRange: paces ? [paces.tempo, paces.tempo * 1.03] : undefined });
        return;
      }
      const q = qualitySession(qKind, Math.round(remaining / n), paces, c.progress, hr ? `${Math.round(hr.z5[1] * 0.84)}-${Math.round(hr.z5[1] * 0.88)}` : undefined);
      sessions.push({ date: iso(d), type: q.type, km: Math.round(remaining / n), note: q.note, paceRange: q.pace });
    } else {
      const withStrides = (strides && k === Math.floor(n / 2)) || (!strides && idx >= c.foundation && !c.noQuality && k === 0 && days.length >= 3 && phase !== 'taper');
      sessions.push({ date: iso(d), type: 'easy', km: Math.round(remaining / n), note: withStrides ? (idx === 1 ? 'Rustige duurloop op een glooiend parcours + 6× 10 s heuvelsprint (steil, krachtig, wandel terug): bouwt kuit- en peeskracht en excentrische tolerantie op voor de latere lange lopen' : 'Rustige duurloop + 4-6 steigerungen (20 s vlot, volledig herstel)') : 'Rustige duurloop', paceRange: easyRange, hrCeiling: easyHr });
    }
  });
  return sessions;
}
