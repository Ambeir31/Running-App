import { StrengthFocus } from './strength';

export type Level = 'beginner' | 'recreational' | 'experienced';
export interface Health {
  age?: number;
  /** Running experience: beginner (< 1 year or restarting), recreational, experienced (several years, regular races). */
  level: Level;
  complaints: string[];
  /** Answered "yes" to the heart/medical screening question (PAR-Q+). */
  medical: boolean;
  /** Minutes the person can run without stopping (under 30: Start to Run first). Default 60. */
  continuousMin?: number;
  /** Extra risk factors from the intake (BMI, sleep, stress, recent injury...): each makes the plan careful. */
  risks?: string[];
  /** Recovery capacity 0.85..1 (sleep, stress, physical work). */
  recovery?: number;
}

export const LEVELS: { id: Level; label: string; hint: string }[] = [
  { id: 'beginner', label: 'Beginner', hint: 'Minder dan 1 jaar of net herbegonnen' },
  { id: 'recreational', label: 'Recreatief', hint: '1 tot 3 jaar regelmatig' },
  { id: 'experienced', label: 'Ervaren', hint: 'Meerdere jaren, wedstrijden' },
];

export const COMPLAINTS: { id: string; label: string; focus: StrengthFocus[] }[] = [
  { id: 'knee', label: 'Knie', focus: ['legs'] },
  { id: 'shin', label: 'Scheen', focus: ['ankle'] },
  { id: 'achilles', label: 'Achilles / kuit', focus: ['ankle'] },
  { id: 'foot', label: 'Voet / enkel', focus: ['ankle'] },
  { id: 'hip', label: 'Heup / bil', focus: ['core'] },
  { id: 'back', label: 'Rug', focus: ['core', 'mobility'] },
  { id: 'shoulder', label: 'Schouder / nek', focus: ['upper', 'mobility'] },
];

export const defaultHealth = (): Health => ({ level: 'recreational', complaints: [], medical: false });

/** A careful plan: longer base phase, ~15% lower peak volume, no hard interval work. */
export const isCareful = (h?: Health) => !!h && (h.level === 'beginner' || h.complaints.length > 0 || h.medical || (h.age ?? 0) >= 55 || (h.risks?.length ?? 0) > 0);

/** Plan level from the health profile: beginner = novice plans (Higdon Novice), experienced = advanced. */
export const trainLevel = (h?: Health) => (h?.level === 'beginner' ? 'novice' : h?.level === 'experienced' ? 'advanced' : 'intermediate') as 'novice' | 'intermediate' | 'advanced';

export function carefulReasons(h?: Health): string[] {
  if (!h) return [];
  const r: string[] = [];
  if (h.level === 'beginner') r.push('beginnersniveau');
  if (h.complaints.length) r.push('bestaande klachten');
  if ((h.age ?? 0) >= 55) r.push('leeftijd');
  if (h.medical) r.push('medische aandachtspunten');
  (h.risks ?? []).forEach((x) => r.push(x));
  return r;
}

/** Strength focus that fits the complaints (suggestion); the person can still change it. */
export function focusFor(complaints: string[]): StrengthFocus[] {
  const set = new Set<StrengthFocus>(['core']);
  complaints.forEach((c) => COMPLAINTS.find((x) => x.id === c)?.focus.forEach((f) => set.add(f)));
  if (complaints.length === 0) return ['legs', 'core', 'ankle'];
  return [...set];
}
