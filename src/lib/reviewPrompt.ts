import { Review } from '@/domain/review';
import { Goal, Week } from '@/domain/types';
import { planSummary } from './planShare';

/** Ready-to-paste request for an independent AI (or human) review of the plan. */
export function reviewPrompt(goal: Goal, weeks: Week[], review: Review, maxHr: number, weeklyKm: number, longestRunKm: number): string {
  return [
    'Je bent een ervaren, gecertificeerde loopcoach en inspanningsfysioloog. Beoordeel onderstaand trainingsschema onafhankelijk en kritisch aan de hand van gangbare literatuur (Daniels, Pfitzinger, Higdon, Seiler 80/20, taper-onderzoek, blessurerisico). Neem niet aan dat het schema klopt.',
    'Geef per onderdeel OK / klein probleem / groot probleem: weekvolume en piek, herstelweken, lange loop (afstand en duur), kwaliteitssessies en tempo\'s, bijwedstrijden, afbouw, kracht, hartslagadvies, haalbaarheid van de streeftijd. Sluit af met de 5 belangrijkste concrete aanpassingen (met getallen) en een eindoordeel. Antwoord in het Nederlands.',
    '',
    planSummary(goal, weeks, review, maxHr, weeklyKm, longestRunKm),
  ].join('\n');
}
