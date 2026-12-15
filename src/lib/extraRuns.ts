import { RunLog, SessionType } from '../domain/types';

/**
 * Trainings you did yourself, outside the plan (e.g. a run on a rest day). They are ordinary logs whose key is
 * `<date>#<id>|<type>`: the `|type` ending keeps the existing progress rules working (long runs, strength, races),
 * and the `#` can never clash with a planned training's key (`<date>|<type>`).
 */
export const EXTRA_TYPES: { type: SessionType; label: string }[] = [
  { type: 'easy', label: 'Rustig' }, { type: 'long', label: 'Lang' }, { type: 'tempo', label: 'Tempo' },
  { type: 'interval', label: 'Interval' }, { type: 'race', label: 'Wedstrijd' }, { type: 'strength', label: 'Kracht' },
];

export const isExtra = (l: Pick<RunLog, 'key'>) => l.key.includes('#');
export const extraType = (l: Pick<RunLog, 'key'>): SessionType => (l.key.split('|')[1] as SessionType) ?? 'easy';
export const extraKey = (date: string, type: SessionType, id = Date.now().toString(36)) => `${date}#${id}|${type}`;
/** Same log under another type: keeps its id so editing never duplicates it. */
export const retype = (key: string, type: SessionType) => `${key.split('|')[0]}|${type}`;

/** Extra trainings logged on a day, oldest first. */
export const extrasOn = (logs: Record<string, RunLog>, date: string) =>
  Object.values(logs).filter((l) => isExtra(l) && l.date === date).sort((a, b) => a.key.localeCompare(b.key));
