import { ADJUST_END, ADJUST_START } from '@/domain/adjust';
import { Review } from '@/domain/review';
import { Goal, Week } from '@/domain/types';
import { planSummary } from './planShare';

/** The coach's task, shared by the copy-paste route and the direct API call. */
export const REVIEW_TASK = [
  'Je bent een ervaren, gecertificeerde loopcoach en inspanningsfysioloog. Beoordeel onderstaand trainingsschema onafhankelijk en kritisch aan de hand van gangbare literatuur (Daniels, Pfitzinger, Higdon, Seiler 80/20, taper-onderzoek, blessurerisico). Neem niet aan dat het schema klopt.',
  'Kijk naar: weekvolume en piek, herstelweken, lange loop (afstand en duur), kwaliteitssessies en tempo\'s, bijwedstrijden, afbouw, kracht, hartslagadvies en de haalbaarheid van de streeftijd. Antwoord in het Nederlands.',
  'Zet al je aanpassingen samen in één aanpassingscode die de app automatisch in het schema verwerkt. Stel alleen aanpassingen voor die echt nodig zijn; laat een veld op null of een lijst leeg als er niets verandert.',
].join('\n');

export const ADJUST_FORMAT = [
  'Formaat van de aanpassingscode (JSON):',
  '{',
  '  "oordeel": "eindoordeel in 1-3 zinnen",',
  '  "punten": ["belangrijkste bevindingen, kort"],',
  '  "aanpassingen": {',
  '    "instellingen": { "loopdagen": 2-6 of null, "kracht": 0-3 of null, "streeftijd": "u:mm:ss" of null, "maxHartslag": getal of null, "weekKm": getal of null, "langsteLoop": getal of null },',
  '    "volume": [ { "van": "jjjj-mm-dd", "tot": "jjjj-mm-dd", "factor": 0.5-1.3 } ],',
  '    "langeLoopMax": km of null,',
  '    "trainingen": [ { "datum": "jjjj-mm-dd", "type": "easy|long|tempo|interval|runwalk|strength" of null, "actie": "wijzig|schrap|verplaats|nieuw", "km": getal of null, "minuten": getal of null, "nieuwType": type of null, "naar": "jjjj-mm-dd" of null, "notitie": "korte uitleg voor de loper" of null } ]',
  '  }',
  '}',
  'Gebruik bij "trainingen" de datum en het type [tussen haken] zoals ze in het schema staan. "instellingen" verandert de basis en herberekent het hele schema; gebruik "trainingen" voor losse sessies.',
].join('\n');

/** Ready-to-paste request for an AI chat; the answer ends with a block the app can read back. */
export function reviewPrompt(goal: Goal, weeks: Week[], review: Review, maxHr: number, weeklyKm: number, longestRunKm: number): string {
  return [
    REVIEW_TASK,
    '',
    ADJUST_FORMAT,
    `Geef eerst je uitleg per onderdeel (OK / klein probleem / groot probleem). Sluit je antwoord af met de aanpassingscode op deze manier, zonder iets erna:`,
    ADJUST_START,
    '{ ...de JSON... }',
    ADJUST_END,
    '',
    planSummary(goal, weeks, review, maxHr, weeklyKm, longestRunKm),
  ].join('\n');
}
