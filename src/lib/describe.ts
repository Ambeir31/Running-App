import { Session } from '@/domain/types';
import { fmtPace } from './dates';

export const TYPE_LABEL: Record<Session['type'], string> = {
  easy: 'Rustige duurloop', long: 'Lange duurloop', tempo: 'Tempoloop', interval: 'Intervaltraining',
  strength: 'Krachttraining', race: 'Wedstrijd', rest: 'Rust', runwalk: 'Lopen en wandelen',
};
/** Size of a session: minutes for run/walk, otherwise km. */
/** The training as it was really done: the logged km and minutes replace the planned ones on screen. */
export const asDone = <T extends Session>(s: T, log?: { km: number; minutes: number }): T =>
  (log ? { ...s, km: log.km > 0 ? log.km : s.km, minutes: log.minutes > 0 ? log.minutes : s.minutes } : s);
export const amountText = (s: Session) => (s.type === 'runwalk' && s.minutes ? `${s.minutes} min` : `${s.km} km`);
export const paceText = (s: Session) => (s.type === 'runwalk' ? 'praattempo' : s.paceRange ? `${fmtPace(s.paceRange[0])}–${fmtPace(s.paceRange[1])} /km` : 'op gevoel');
/** Heart rate guidance from the person's own max HR; without a watch the plan steers on feel. */
export const hrText = (s: Session, maxHr?: number) => {
  if (s.type === 'runwalk') return 'je kan praten';
  if (!maxHr) return s.type === 'tempo' ? 'pittig (7/10)' : s.type === 'interval' ? 'hard (8-9/10)' : s.type === 'easy' || s.type === 'long' ? 'rustig (praattempo)' : '—';
  const p = (f: number) => Math.round(maxHr * f);
  if (s.type === 'long' && s.note.includes('wedstrijdtempo')) return `rustig max ${s.hrCeiling ?? p(0.75)}, tempo ${p(0.76)}-${p(0.835)}`;
  if (s.hrCeiling) return `max ${s.hrCeiling} bpm`;
  return s.type === 'tempo' ? `${p(0.84)}–${p(0.88)} bpm` : s.type === 'interval' ? `${p(0.9)}+ bpm` : '—';
};
