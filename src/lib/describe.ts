import { Session } from '@/domain/types';
import { fmtPace } from './dates';

export const TYPE_LABEL: Record<Session['type'], string> = {
  easy: 'Rustige duurloop', long: 'Lange duurloop', tempo: 'Tempoloop', interval: 'Intervaltraining',
  strength: 'Krachttraining', race: 'Wedstrijd', rest: 'Rust',
};
export const paceText = (s: Session) => (s.paceRange ? `${fmtPace(s.paceRange[0])}–${fmtPace(s.paceRange[1])} /km` : '—');
export const hrText = (s: Session) =>
  s.type === 'long' && s.note.includes('wedstrijdtempo') ? `rustig max ${s.hrCeiling}, tempo 150-158` : s.hrCeiling ? `max ${s.hrCeiling} bpm` : s.type === 'tempo' ? '165–175 bpm' : s.type === 'interval' ? '180+ bpm' : '—';
