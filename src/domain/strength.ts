export type StrengthFocus = 'legs' | 'core' | 'ankle' | 'upper' | 'mobility';
export interface Routine { id: StrengthFocus; name: string; legs: boolean; exercises: string[] }

export const STRENGTH_ROUTINES: Routine[] = [
  { id: 'legs', name: 'Kracht benen & knieën', legs: true, exercises: ['Split squat 3x10 per been', 'Step-down 3x10 per been', 'Romanian deadlift (1 been) 3x8', 'Calf raise 3x15', 'Wall sit 3x40s'] },
  { id: 'core', name: 'Core & heup', legs: false, exercises: ['Plank 3x45s', 'Zijwaartse plank 3x30s per kant', 'Hip thrust 3x12', 'Copenhagen plank 3x20s', 'Dead bug 3x10'] },
  { id: 'ankle', name: 'Enkels & stabiliteit', legs: false, exercises: ['Calf raise (1 been) 3x12', 'Single-leg balans 3x30s', 'Enkelbandjes lateraal 3x15', 'Lateral band walk 3x12', 'Single-leg squat naar bank 3x8'] },
  { id: 'upper', name: 'Bovenlichaam & houding', legs: false, exercises: ['Push-up 3x10', 'Roeien met band of dumbbell 3x12', 'Schouderpress 3x10', 'Face pull met band 3x15', 'Pallof press 3x10 per kant'] },
  { id: 'mobility', name: 'Mobiliteit & rug', legs: false, exercises: ['Bird dog 3x10 per kant', 'Cat-cow 2x10', 'Heupflexor stretch 2x40s per kant', 'Thoracale rotatie 2x10 per kant', 'Hamstring mobiliteit 2x40s per kant'] },
];

export const STRENGTH_FOCUS: { id: StrengthFocus; label: string }[] = [
  { id: 'legs', label: 'Benen & knieën' }, { id: 'core', label: 'Core & heup' }, { id: 'ankle', label: 'Enkels & stabiliteit' },
  { id: 'upper', label: 'Bovenlichaam' }, { id: 'mobility', label: 'Mobiliteit & rug' },
];

/** Default focus: what runners usually need. Used when the person never chose. */
export const DEFAULT_FOCUS: StrengthFocus[] = ['legs', 'core', 'ankle'];

/** Routines for the chosen focus (in a fixed order); falls back to the default when nothing valid is chosen. */
export function routinesFor(focus?: StrengthFocus[]): Routine[] {
  const picked = STRENGTH_ROUTINES.filter((r) => (focus ?? DEFAULT_FOCUS).includes(r.id));
  return picked.length ? picked : STRENGTH_ROUTINES.filter((r) => DEFAULT_FOCUS.includes(r.id));
}
