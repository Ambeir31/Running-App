export const STRENGTH_ROUTINES: { name: string; exercises: string[] }[] = [
  { name: 'Kracht benen & knieën', exercises: ['Split squat 3x10 per been', 'Step-down 3x10 per been', 'Romanian deadlift (1 been) 3x8', 'Calf raise 3x15', 'Wall sit 3x40s'] },
  { name: 'Core & heup', exercises: ['Plank 3x45s', 'Zijwaartse plank 3x30s per kant', 'Hip thrust 3x12', 'Copenhagen plank 3x20s', 'Dead bug 3x10'] },
  { name: 'Enkels & stabiliteit', exercises: ['Calf raise (1 been) 3x12', 'Single-leg balans 3x30s', 'Enkelbandjes lateraal 3x15', 'Lateral band walk 3x12', 'Single-leg squat naar bank 3x8'] },
];

export const strengthRoutine = (i: number) => STRENGTH_ROUTINES[i % STRENGTH_ROUTINES.length];
