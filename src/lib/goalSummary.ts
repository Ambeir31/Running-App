import { Assessment } from '../domain/activities';
import { Agenda } from '../domain/agenda';
import { COMPLAINTS, Health, LEVELS } from '../domain/health';
import { fmtGoalTime } from '../domain/fitness';
import { DEFAULT_FOCUS, STRENGTH_FOCUS } from '../domain/strength';
import { Availability, Goal, Week } from '../domain/types';

const MONTHS = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const shortDate = (iso: string) => { const [, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]}`; };
const km = (n: number) => `${Math.round(n * 10) / 10} km`;

export const goalSummary = (g: Goal) =>
  [g.kind === 'start' ? '30 min aan één stuk' : km(g.distanceKm), shortDate(g.raceDate), g.targetTimeMin ? fmtGoalTime(g.targetTimeMin, g.distanceKm) : null].filter(Boolean).join(' · ');

export function runDaysSummary(a: Availability): string {
  const n = a.maxRunDays ?? 5;
  const off = a.unavailable.length;
  return `${n}× per week${off ? ` · ${off} ${off === 1 ? 'periode' : 'periodes'} vrij` : ''}`;
}

/** Only what is chosen: the focus is not mentioned when there is no strength training. */
export function strengthSummary(a: Availability): string {
  const n = a.strengthPerWeek ?? 2;
  if (n === 0) return 'Geen';
  const focus = a.strengthFocus ?? DEFAULT_FOCUS;
  const names = STRENGTH_FOCUS.filter((f) => focus.includes(f.id)).map((f) => f.label);
  return `${n}× per week · ${names.join(', ')}`;
}

export function healthSummary(h: Health): string {
  const level = LEVELS.find((l) => l.id === h.level)?.label ?? '';
  const compl = COMPLAINTS.filter((c) => h.complaints.includes(c.id)).map((c) => c.label);
  const cont = h.continuousMin !== undefined && h.continuousMin < 30 ? 'Start to Run' : null;
  return [level, cont, compl.length ? compl.join(', ') : 'geen klachten', h.medical ? 'medische aandacht' : null].filter(Boolean).join(' · ');
}

export const dataSummary = (maxHr: number | undefined, weeklyKm: number, longestRunKm: number) =>
  `${maxHr ? `${maxHr} bpm` : 'op gevoel'} · ${weeklyKm > 0 ? `${weeklyKm} km/week · langste loop ${longestRunKm} km` : 'start vanaf nul'}`;

/** The intake row: which route the plan takes (or an invitation to do the quiz). */
export function intakeSummary(done: boolean, weeks: Week[]): string {
  if (!done) return 'Nog niet gedaan · tik om je schema op jou af te stemmen';
  const start = weeks.filter((w) => w.phase === 'start').length;
  return start ? `Start to Run ${start} wk → opbouw ${weeks.length - start} wk` : `Opbouw ${weeks.length} weken`;
}

/** The level row: what the data shows, and a nudge when the plan no longer fits. */
export function levelSummary(a: Assessment | undefined, drift: string[]): string {
  if (!a) return 'Importeer je Garmin-loopjes om je huidige niveau te bepalen';
  const level = LEVELS.find((l) => l.id === a.level)?.label ?? '';
  return [drift.length ? 'Bijwerken aanbevolen' : null, level, `${a.weeklyKm} km/week`, a.vdot ? `VDOT ${a.vdot.toFixed(1)}` : null].filter(Boolean).join(' · ');
}

/** The agenda row: imported or not, and how many trainings it moved. */
export function agendaSummary(a: Agenda | undefined, moved: number): string {
  if (!a) return 'Koppel je iPhone-agenda: trainingen passen zich aan je afspraken aan';
  const old = !!a.linked?.iphone && (Date.now() - Date.parse(a.linked.iphone)) / 86400000 > 7;
  if (old) return `iPhone-agenda ouder dan een week: werk ze bij · ${a.events.length} afspraken`;
  return [`${a.events.length} afspraken`, a.auto === false ? 'enkel tonen' : `${moved} ${moved === 1 ? 'training' : 'trainingen'} verplaatst`, `${a.window.from}–${a.window.to}`].join(' · ');
}

/** The connections row: what is linked. */
export function linksSummary(strava: boolean, google: boolean, outlook: boolean, iphone = false): string {
  const on = [strava && 'Strava (Garmin)', iphone && 'iPhone-agenda', google && 'Google Agenda', outlook && 'Outlook'].filter(Boolean);
  return on.length ? `Gekoppeld: ${on.join(', ')}` : 'Koppel Strava (voor je Garmin) en je agenda';
}
