import { fmtPace } from '../domain/fitness';
import { effortKm } from '../domain/programs';
import { Fitness, Goal, Week } from '../domain/types';

/** Research behind the plan, per goal (shown as "Waarop gebaseerd"). */
export function sourcesFor(goal: Goal, weeks: Week[]): string[] {
  const out: string[] = [];
  if (goal.kind === 'start' || weeks.some((w) => w.phase === 'start')) {
    out.push('NHS Couch to 5K: 9 weken, 3× per week, van 1 min lopen/1,5 min wandelen naar 30 min lopen.');
    out.push('Start2Run (Atletiek Vlaanderen, UZ Leuven): 10 weken, 3× per week tot 5 km of 30 min; trager 12-wekenschema bij risico.');
    out.push('DANO-RUN (Nielsen e.a.): beginners met BMI > 30 of ouder dan 45 bouwen beter trager op.');
  }
  const ek = effortKm(goal);
  if (goal.kind !== 'start') {
    if (ek <= 12) out.push('Hal Higdon 5K/10K Novice en Intermediate: 6-8 weken, novice zonder intervallen, lange loop tot ±1,5× de wedstrijdafstand.');
    if (goal.distanceKm > 7 && goal.distanceKm <= 12) out.push('5K-naar-10K-overgang (Nuffield Health, TrainingPeaks): ±8 weken zodra 5 km aan één stuk lukt.');
    if (ek > 12 && ek <= 25) out.push('Hal Higdon Half Marathon Novice: 12 weken, lange loop van 6 naar 16 km; start met ±25 km per week en een loop van 8 km (Active.com).');
    if (ek > 25) out.push('Marathon (Higdon, Pfitzinger, Daniels, Hansons): 16-20 weken, lange loop 26-32 km, 3 weken afbouw.');
    if (goal.kind === 'trail') out.push('Trailplannen 20-30 km (TrainingPeaks, RunForce): wekelijks heuvelwerk, stevig wandelen bergop, techniek bergaf, sturen op inspanning; 1 km extra per 100 m D+.');
    if (ek > 21 && goal.ambition !== 'time') out.push('Galloway run-walk-run: geplande wandelpauzes maken lange afstanden haalbaar en verkleinen blessurerisico.');
    out.push('Daniels Running Formula: trainingstempo\'s uit je VDOT; ±80% rustig (Seiler).');
    out.push('Afbouw: Bosquet 2007, 41-60% minder volume, intensiteit behouden.');
  }
  out.push('PAR-Q+ en ACSM 2015: gezondheidscheck vóór je begint te sporten.');
  return out;
}

/** Race plan, sized to the goal (no marathon fuel advice for a 5 km). */
export function raceplanFor(goal: Goal, f: Fitness): string {
  if (goal.kind === 'start') return 'Eindtest: loop 30 minuten aan één stuk in praattempo. Lukt het nog niet helemaal? Herhaal de laatste week, dat is normaal.';
  const gp = goal.targetTimeMin ? goal.targetTimeMin / goal.distanceKm : undefined;
  const hr = f.maxHr ? Math.round(f.maxHr * 0.81) : undefined;
  if (f.level === 'novice' || f.level === 'starter' || goal.ambition === 'finish') {
    return goal.distanceKm >= 21
      ? 'Doel is uitlopen: start trager dan je denkt, wandel eventueel 30 tot 60 s elke 1 à 2 km (Galloway) en drink bij elke post. Versnel pas in het laatste stuk als je je goed voelt.'
      : 'Doel is uitlopen: start rustig in de achterste groep, loop op praattempo en versnel enkel in de laatste kilometer als het goed voelt.';
  }
  if (!gp) return 'Start rustig, bewaar de eerste helft en versnel pas in het laatste derde.';
  if (goal.distanceKm >= 40) return `Start op ${fmtPace(gp + 0.08)}/km en loop niet sneller dan ${fmtPace(gp)}/km tot km 30${hr ? `; blijf tot dan onder ongeveer ${hr} bpm` : ''}. Versnel pas in de laatste 10 km als het goed voelt. Neem 60 g koolhydraten per uur.`;
  if (goal.distanceKm >= 20) return `Start op ${fmtPace(gp + 0.05)}/km, loop de eerste helft gelijkmatig en versnel na km 15 als het goed voelt. Een gel rond km 10-12 helpt.`;
  return `Start op ${fmtPace(gp + 0.03)}/km (niet sneller), houd het tempo vast in het midden en geef alles in de laatste kilometer.`;
}

/** Rules next to the training, only those that fit this goal. */
export function rulesFor(goal: Goal, f: Fitness): [string, string][] {
  const long = effortKm(goal) >= 21;
  const rules: [string, string][] = [];
  if (long) rules.push(['Brandstof', 'Oefen op lange lopen vanaf ±20 km je wedstrijdbrandstof: ongeveer 60 g koolhydraten per uur (gel, drank, banaan). Probeer niets nieuws op wedstrijddag.']);
  else rules.push(['Drinken', 'Drink gewoon naar dorst; bij lopen onder het uur is extra voeding niet nodig. Bij warm weer neem je water mee.']);
  if (goal.kind === 'start' || f.level === 'starter') rules.push(['Te zwaar?', 'Lukt een sessie niet, herhaal dan die week. Spierpijn is normaal, pijn in gewrichten, schenen of pezen niet: neem dan extra rust.']);
  rules.push(['Gemiste training', '1 tot 3 dagen gemist: ga gewoon verder, niet inhalen. Een week gemist: hervat op het niveau van de week ervoor. Twee weken of meer: bouw bewust terug en bekijk je doel opnieuw.']);
  rules.push(['Ziek of pijn', 'Bij koorts of ziekte geen training. Pas weer rustig starten na 1 tot 2 dagen zonder klachten. Aanhoudende pijn: rust en laat het nakijken.']);
  rules.push([goal.kind === 'start' ? 'Eindtest' : 'Raceplan', raceplanFor(goal, f)]);
  if (goal.kind !== 'start') rules.push(['Laatste dagen', long
    ? 'De 2 dagen voor de wedstrijd mag je koolhydraatrijker eten (ongeveer 8 tot 10 g per kg lichaamsgewicht per dag), blijf drinken en probeer niets nieuws. Geen zware beenkracht de laatste 2 weken.'
    : 'Eet en slaap normaal, probeer niets nieuws. De dag ervoor kort en rustig lopen of rust; geen zware beenkracht de laatste week.']);
  return rules;
}
