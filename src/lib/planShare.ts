import { Review } from '@/domain/review';
import { Goal, Week } from '@/domain/types';
import { fmtGoalTime } from '@/domain/fitness';
import { prettyDate } from './dates';
import { PHASE_LABEL } from './coachText';
import { amountText, TYPE_LABEL } from './describe';

/** Plain-text summary to hand to a coach, physio or doctor. */
export function planSummary(goal: Goal, weeks: Week[], review: Review, maxHr: number, weeklyKm: number, longestRunKm: number): string {
  const lines: string[] = [];
  lines.push(`TRAININGSSCHEMA TER CONTROLE`);
  lines.push(`Doel: ${goal.name ?? 'Wedstrijd'} · ${Math.round(goal.distanceKm * 10) / 10} km op ${prettyDate(goal.raceDate)} ${goal.raceDate.slice(0, 4)}`);
  if (goal.targetTimeMin) lines.push(`Streeftijd: ${fmtGoalTime(goal.targetTimeMin, goal.distanceKm)}`);
  lines.push(`Startniveau: ${weeklyKm} km/week, langste loop ${longestRunKm} km, max. hartslag ${maxHr} bpm`);
  lines.push('');
  lines.push(`Automatische controle: ${review.passed}/${review.total} in orde`);
  review.checks.forEach((c) => lines.push(`${c.ok ? '[ok]  ' : '[let op]'} ${c.title}: ${c.detail} (bron: ${c.source})`));
  lines.push('');
  weeks.forEach((w, i) => {
    lines.push(`Week ${i + 1} (${w.start}) · ${PHASE_LABEL[w.phase]} · ${w.targetKm} km`);
    w.sessions.forEach((s) => lines.push(`  ${s.date} (${prettyDate(s.date)}) [${s.type}]: ${s.type === 'strength' ? `Kracht (${s.note})` : `${TYPE_LABEL[s.type]} ${amountText(s)}`}`));
  });
  lines.push('');
  lines.push('Vraag: klopt dit schema voor mijn niveau, doel en eventuele blessures? Graag opmerkingen per week.');
  return lines.join('\n');
}
