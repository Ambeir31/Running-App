import { applyEdits, CoachAnswer, mergeEdits, TrainingEdit } from '../domain/adjust';
import { fmtGoalTime, parseTime } from '../domain/fitness';
import { buildPlan } from '../domain/planner';
import { prettyDate } from '../lib/dates';
import { TYPE_LABEL } from '../lib/describe';
import { fitnessOf, Stored } from './profiles';

/** The last coach check that was applied, with what is needed to undo it. */
export interface CoachResult {
  at: string; oordeel: string; punten: string[]; lines: string[]; skipped: string[];
  undo?: Partial<Stored>;
}

const pct = (f: number) => `${f > 1 ? '+' : '−'}${Math.round(Math.abs(f - 1) * 100)} %`;
const label = (t: string | null) => (t && t in TYPE_LABEL ? TYPE_LABEL[t as keyof typeof TYPE_LABEL] : 'training');
const editLine = (e: TrainingEdit) => {
  const what = `${prettyDate(e.datum)} · ${label(e.type)}`;
  if (e.actie === 'schrap') return `${what}: geschrapt`;
  if (e.actie === 'verplaats') return `${what}: verplaatst naar ${prettyDate(e.naar!)}`;
  if (e.actie === 'nieuw') return `${prettyDate(e.datum)}: nieuwe ${label(e.nieuwType ?? e.type ?? 'easy').toLowerCase()}${e.km ? ` (${e.km} km)` : e.minuten ? ` (${e.minuten} min)` : ''}`;
  const parts = [e.nieuwType ? `wordt ${label(e.nieuwType).toLowerCase()}` : '', e.km !== null ? `${e.km} km` : '', e.minuten !== null ? `${e.minuten} min` : '', e.notitie ? 'met coachnotitie' : ''].filter(Boolean);
  return `${what}: ${parts.join(', ')}`;
};

/**
 * Apply a coach answer to a stored profile. Settings change the inputs of the planner; session
 * edits are stored and applied on top of the rebuilt plan. Returns the new profile, a readable
 * list of what changed, and the old values for "Ongedaan maken".
 */
export function applyCoach(s: Stored, a: CoachAnswer, today: string): { next: Stored; result: CoachResult } {
  const adj = a.aanpassingen, ins = adj.instellingen;
  const lines: string[] = [];
  const undo: Partial<Stored> = { goal: s.goal, avail: s.avail, maxHr: s.maxHr, weeklyKm: s.weeklyKm, longestRunKm: s.longestRunKm, edits: s.edits, moves: s.moves };
  const next: Stored = { ...s, avail: { ...s.avail }, goal: { ...s.goal }, moves: { ...s.moves } };

  if (ins.loopdagen !== null && ins.loopdagen !== (s.avail.maxRunDays ?? 4)) { lines.push(`Loopdagen: ${s.avail.maxRunDays ?? 4} → ${ins.loopdagen} per week`); next.avail.maxRunDays = ins.loopdagen; }
  if (ins.kracht !== null && ins.kracht !== (s.avail.strengthPerWeek ?? 2)) { lines.push(`Krachttraining: ${s.avail.strengthPerWeek ?? 2} → ${ins.kracht} per week`); next.avail.strengthPerWeek = ins.kracht; }
  if (ins.streeftijd) {
    const min = parseTime(ins.streeftijd, s.goal.distanceKm);
    if (min && min !== s.goal.targetTimeMin) { lines.push(`Streeftijd: ${s.goal.targetTimeMin ? fmtGoalTime(s.goal.targetTimeMin, s.goal.distanceKm) : 'geen'} → ${fmtGoalTime(min, s.goal.distanceKm)}`); next.goal.targetTimeMin = min; }
  }
  if (ins.maxHartslag !== null && ins.maxHartslag !== s.maxHr) { lines.push(`Max. hartslag: ${s.maxHr} → ${ins.maxHartslag} bpm`); next.maxHr = ins.maxHartslag; }
  if (ins.weekKm !== null && ins.weekKm !== s.weeklyKm) { lines.push(`Huidige km per week: ${s.weeklyKm} → ${ins.weekKm}`); next.weeklyKm = ins.weekKm; }
  if (ins.langsteLoop !== null && ins.langsteLoop !== s.longestRunKm) { lines.push(`Langste loop nu: ${s.longestRunKm} → ${ins.langsteLoop} km`); next.longestRunKm = ins.langsteLoop; }

  adj.volume.forEach((v) => lines.push(`Volume ${prettyDate(v.van)} – ${prettyDate(v.tot)}: ${pct(v.factor)}`));
  if (adj.langeLoopMax !== null) lines.push(`Lange loop hoogstens ${adj.langeLoopMax} km`);
  next.edits = mergeEdits(s.edits, adj);

  // Moves go into the normal move list, keyed by the planned date and type of the session.
  const rebuilt = buildPlan(next.goal, fitnessOf(next), next.avail, next.planStart);
  const skipped: string[] = [];
  for (const e of adj.trainingen.filter((t) => t.actie === 'verplaats')) {
    const s0 = rebuilt.flatMap((w) => w.sessions).find((x) => x.date === e.datum && (e.type ? x.type === e.type : x.type !== 'strength' && x.type !== 'rest'));
    if (!s0) { skipped.push(editLine(e)); continue; }
    next.moves[`${s0.date}|${s0.type}`] = e.naar!;
    lines.push(editLine(e));
  }
  const { unmatched } = applyEdits(rebuilt, { volume: [], trainingen: adj.trainingen.filter((t) => t.actie !== 'verplaats') });
  adj.trainingen.filter((t) => t.actie !== 'verplaats').forEach((e) => (unmatched.includes(e) ? skipped : lines).push(editLine(e)));
  if (unmatched.length) next.edits = { ...next.edits, trainingen: next.edits.trainingen.filter((t) => !unmatched.includes(t)) };

  const result: CoachResult = { at: today, oordeel: a.oordeel, punten: a.punten, lines, skipped, undo: lines.length ? undo : undefined };
  return { next: { ...next, coach: result }, result };
}

/** Put back what the last coach check changed. */
export function undoCoach(s: Stored): Stored {
  if (!s.coach?.undo) return s;
  return { ...s, ...s.coach.undo, coach: { ...s.coach, undo: undefined, lines: [], skipped: [], oordeel: s.coach.oordeel } };
}
