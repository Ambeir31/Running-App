import { Session } from './types';

/**
 * Start to Run: from zero to 30 minutes of continuous running, 3 sessions a week.
 * Built from NHS Couch to 5K (9 weeks, week 1 = 8× 60 s run / 90 s walk) and the Flemish
 * Start2Run / UZ Leuven schedules (10 weeks, 3×/week); the slower 12-week variant
 * (repeating early stages) is used for people with a higher injury risk (DANO-RUN).
 */
export interface Stage { run: number; walk: number; reps: number }

/** Run/walk stages in seconds. Stage index 0..11; stage 11 is 30 minutes non-stop. */
export const STAGES: Stage[] = [
  { run: 60, walk: 90, reps: 8 },
  { run: 90, walk: 120, reps: 6 },
  { run: 120, walk: 90, reps: 5 },
  { run: 180, walk: 90, reps: 4 },
  { run: 300, walk: 150, reps: 3 },
  { run: 480, walk: 150, reps: 2 },
  { run: 600, walk: 120, reps: 2 },
  { run: 720, walk: 90, reps: 2 },
  { run: 1200, walk: 0, reps: 1 },
  { run: 1500, walk: 0, reps: 1 },
  { run: 1680, walk: 0, reps: 1 },
  { run: 1800, walk: 0, reps: 1 },
];

/** Standard 10 weeks (Start2Run) and careful 12 weeks (repeats the early stages). */
const STANDARD = [0, 1, 2, 3, 4, 5, 6, 7, 9, 11];
const CAREFUL = [0, 1, 1, 2, 3, 4, 4, 5, 6, 7, 9, 11];

/** First stage someone can start at, by the minutes they can already run without stopping. */
export function entryStage(continuousMin: number): number {
  if (continuousMin >= 30) return STAGES.length;
  if (continuousMin >= 15) return 8;
  if (continuousMin >= 5) return 5;
  if (continuousMin >= 1) return 2;
  return 0;
}

/** Stage per week for this person (empty when they already run 30 min non-stop). */
export function startToRunWeeks(continuousMin: number, careful: boolean): number[] {
  const seq = careful ? CAREFUL : STANDARD;
  const from = entryStage(continuousMin);
  const i = seq.findIndex((s) => s >= from);
  return i < 0 ? [] : seq.slice(i);
}

const WARM = 5; // brisk walk warm-up and cool-down, minutes
const PACE = 7.5; // rough min/km for a beginner jog (for the weekly-volume estimate only)

const mmss = (sec: number) => (sec % 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : `${sec / 60} min`);

export function stageText(st: Stage): string {
  if (st.walk === 0) return `${st.run / 60} minuten rustig lopen aan één stuk`;
  return `${st.reps} × (${mmss(st.run)} lopen · ${mmss(st.walk)} wandelen)`;
}

/** Minutes and estimated km of one session at a stage. */
export function stageSession(date: string, stage: number, last: boolean): Session {
  const st = STAGES[stage];
  const minutes = Math.round((st.reps * (st.run + st.walk)) / 60) + 2 * WARM;
  const runMin = (st.reps * st.run) / 60;
  const km = Math.round(((runMin / PACE) + ((minutes - runMin) / 12)) * 10) / 10;
  const finalTest = last && stage === STAGES.length - 1;
  const note = finalTest
    ? 'Eindtest: 30 minuten aan één stuk lopen, in praattempo. Proficiat, je bent een loper!'
    : `${WARM} min stevig wandelen · ${stageText(st)} · ${WARM} min uitwandelen. Loop zo traag dat je kan praten; lukt een week niet, herhaal ze gerust.`;
  return { date, type: 'runwalk', km, minutes, note, intervals: { ...st } };
}

/** Galloway run-walk-run advice for race day when someone is not yet ready to run the whole distance. */
export function gallowayAdvice(stage: number): string {
  const st = STAGES[Math.min(stage, STAGES.length - 1)];
  if (st.walk === 0) return 'Loop rustig en wandel gerust 30 s elke 1-2 km (Galloway run-walk-run): zo kom je fris over de streep.';
  return `Loop de wedstrijd met looppauzes zoals op training (${mmss(st.run)} lopen · ${mmss(Math.min(st.walk, 60))} wandelen, Galloway run-walk-run). Starten in de achterste startgroep is prima.`;
}
