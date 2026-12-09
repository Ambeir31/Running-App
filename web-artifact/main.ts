import { buildPlan } from '../src/domain/planner';
import { fmtGoalTime, parseTime, predictTimeMin, realisticTimeMin } from '../src/domain/fitness';
import { hrZones } from '../src/domain/hrzones';
import { carefulReasons, COMPLAINTS, focusFor, isCareful, LEVELS } from '../src/domain/health';
import { analyzeIntake, bmiOf, CONTINUOUS, defaultIntake, EXPERIENCE, Intake, intakeToProfile, PARQ, SLEEP, SPORTS, stepProblem, STRESS } from '../src/domain/intake';
import { planTrack } from '../src/domain/programs';
import { stageText } from '../src/domain/startToRun';
import { PHASE_LABEL } from '../src/lib/coachText';
import { rulesFor, sourcesFor } from '../src/lib/goalTexts';
import { DEFAULT_FOCUS, STRENGTH_FOCUS } from '../src/domain/strength';
import { Availability, Goal, GOAL_PRESETS, Session } from '../src/domain/types';
import { daysUntil, prettyDate, toIso, todayIso, weekdayShort } from '../src/lib/dates';
import { amountText, hrText, paceText, TYPE_LABEL } from '../src/lib/describe';
import { dataSummary, goalSummary, healthSummary, intakeSummary, runDaysSummary, strengthSummary } from '../src/lib/goalSummary';
import { fitnessOf, neutralData, newId, normalize, ProfileList, Stored } from '../src/state/profiles';

interface Feedback { date: string; type: string; rpe: number; fatigue: number; pain: string[]; note: string }
type Placed = Session & { origDate: string };

// The first profile keeps the original key, so data saved before profiles existed stays untouched.
const META_KEY = 'running-coach/profiles';
const keyOf = (id: string) => (id === 'main' ? 'running-coach/v1' : `running-coach/profile/${id}`);

// localStorage may be missing or throw in a sandboxed frame: fall back to memory.
const memory = new Map<string, string>();
const store = {
  get(k: string): string | null { try { return localStorage.getItem(k) ?? memory.get(k) ?? null; } catch { return memory.get(k) ?? null; } },
  set(k: string, v: string) { memory.set(k, v); try { localStorage.setItem(k, v); } catch { /* ignore */ } },
  del(k: string) { memory.delete(k); try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
const parse = (raw: string | null): unknown => { try { return raw ? JSON.parse(raw) : null; } catch { return null; } };

let meta: ProfileList = (() => {
  const m = parse(store.get(META_KEY)) as ProfileList | null;
  return m?.list?.length ? m : { active: 'main', list: [{ id: 'main', name: 'Mijn profiel' }] };
})();
let state: Stored = normalize(parse(store.get(keyOf(meta.active))), todayIso());
let picked = false; // every start begins with the profile picker
const saveMeta = () => store.set(META_KEY, JSON.stringify(meta));
function save() { store.set(keyOf(meta.active), JSON.stringify(state)); }
function loadProfile(id: string, fresh?: Stored) {
  meta = { ...meta, active: id }; saveMeta();
  state = fresh ?? normalize(parse(store.get(keyOf(id))), todayIso());
  if (fresh) save();
}

const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const ORDER = [1, 2, 3, 4, 5, 6, 0];
const PARTS = ['Kuit', 'Scheen', 'Enkel', 'Knie', 'Heup', 'Rug', 'Voet'];
const fbs = () => state.feedback as unknown as Feedback[];
let moving: Placed | null = null;
let fb = { rpe: 5, fatigue: 3, pain: [] as string[] };

function plan() {
  const weeks = buildPlan(state.goal, fitnessOf(state), state.avail, state.planStart || todayIso());
  const byDate: Record<string, Placed[]> = {};
  weeks.flatMap((w) => w.sessions).forEach((x) => {
    const date = state.moves[`${x.date}|${x.type}`] ?? x.date;
    (byDate[date] ??= []).push({ ...x, date, origDate: x.date });
  });
  return { weeks, byDate };
}

const link = (h: string) => `#${h}`;
const typeKey = (x: Placed) => `training-${x.origDate}-${x.type}`;

function statTile(label: string, value: string, dark = false) {
  return `<div class="stat${dark ? ' dark' : ''}"><div class="sl">${esc(label)}</div><div class="sv">${esc(value)}</div></div>`;
}
const pill = (label: string, attrs: string, cls = '') => `<button class="pill ${cls}" ${attrs}>${esc(label)}</button>`;

function sessionTitle(x: Placed) { return x.type === 'strength' ? x.note : x.km ? amountText(x) : x.note; }
const maxHrNow = () => fitnessOf(state).maxHr;

function viewToday(): string {
  const { weeks, byDate } = plan();
  const today = todayIso();
  const todays = byDate[today] ?? [];
  const upcoming = Object.keys(byDate).filter((d) => d > today).sort().slice(0, 6);
  const run = todays.find((x) => x.type !== 'strength');
  let h = `<div class="kicker pr">${esc(state.goal.name)} · nog ${daysUntil(state.goal.raceDate)} dagen</div><h1>Training van vandaag</h1><div class="muted">${esc(prettyDate(today))}</div>`;
  if (!todays.length) h += `<div class="card"><h2>Rustdag</h2><div class="muted">Geen training gepland. Herstel is ook training.</div></div>`;
  todays.forEach((x) => {
    h += `<div class="card dark"><div class="kicker light">${esc(TYPE_LABEL[x.type])}</div><div class="big">${esc(sessionTitle(x))}</div>`;
    if (x.type !== 'strength') h += `<div class="row">${statTile('Tempo (indicatief)', paceText(x), true)}${statTile('Hartslag', hrText(x, maxHrNow()), true)}</div>${x.intervals ? `<div class="light" style="margin-top:10px">${esc(stageText(x.intervals))}</div>` : ''}`;
    if (x.exercises) h += `<div class="light" style="margin-top:12px">${x.exercises.length} oefeningen</div>`;
    h += `<div class="stack"><a class="pill light-btn" href="${link(typeKey(x))}">Bekijk training</a>`;
    h += `</div></div>`;
  });
  if (run) h += `<a class="pill" style="margin-top:16px" href="${link(`feedback-${today}-${run.type}`)}">Hoe ging het? Feedback geven</a>`;
  const cw = weeks.find((w) => w.start <= today && today < toIso(new Date(new Date(w.start + 'T00:00:00Z').getTime() + 7 * 86400000))) ?? weeks[0];
  if (cw) h += `<div class="kicker" style="margin-top:28px">Deze week · ${esc(PHASE_LABEL[cw.phase])} · ±${cw.targetKm} km</div>`;
  upcoming.forEach((d) => {
    h += `<div class="card small"><div class="day">${esc(prettyDate(d))}</div><div class="muted">${esc(byDate[d].map((x) => (x.type === 'strength' ? 'Kracht' : `${TYPE_LABEL[x.type]} ${amountText(x)}`)).join(' + '))}</div></div>`;
  });
  return h;
}

function viewWeek(): string {
  const { weeks, byDate } = plan();
  const today = todayIso();
  const week = weeks.find((w) => w.start <= today && today < toIso(new Date(new Date(w.start + 'T00:00:00Z').getTime() + 7 * 86400000))) ?? weeks[0];
  const days = Array.from({ length: 7 }, (_, i) => new Date(new Date(week.start + 'T00:00:00Z').getTime() + i * 86400000).toISOString().slice(0, 10));
  let h = `<h1>Week</h1><div class="muted">Week ${weeks.indexOf(week) + 1} van ${weeks.length} · ${esc(PHASE_LABEL[week.phase])} · ±${week.targetKm} km</div>`;
  days.forEach((d) => {
    h += `<div class="card small"><div class="day">${esc(prettyDate(d))}</div>`;
    const list = byDate[d] ?? [];
    if (!list.length) h += `<div class="muted">Rust</div>`;
    list.forEach((x, i) => {
      h += `<div class="item"><a href="${link(typeKey(x))}">${esc(x.type === 'strength' ? x.note : `${TYPE_LABEL[x.type]} · ${amountText(x)}`)}</a>`;
      if (x.type !== 'race') h += `<button class="link" data-move="${esc(d)}|${i}">Verplaats</button>`;
      h += `</div>`;
    });
    h += `</div>`;
  });
  h += trackCard(weeks);
  if (moving) {
    h += `<div class="sheetwrap"><div class="sheet"><h2>Verplaats naar</h2>${days.map((d) => pill(prettyDate(d), `data-moveto="${d}"`)).join('')}${pill('Annuleren', 'data-cancel-move', 'muted-pill')}</div></div>`;
  }
  return h;
}

/** The route to the goal, the rules that fit it and the research behind it. */
function trackCard(weeks: { phase: string }[]): string {
  const f = fitnessOf(state);
  const tr = planTrack(state.goal, f, state.avail.maxRunDays ?? 5, weeks.length);
  const start = weeks.filter((w) => w.phase === 'start').length;
  const segs = [...(start ? [{ label: 'Start to Run', weeks: start, why: tr.segments.find((x) => x.kind === 'start')?.why ?? '' }] : []), ...tr.segments.filter((x) => x.kind !== 'start')];
  let h = `<div class="card"><div class="kicker">Jouw traject · ${weeks.length} weken</div>`;
  segs.forEach((g, i) => { h += `<div style="margin-top:10px"><b>${i + 1}. ${esc(g.label)} · ${g.weeks} ${g.weeks === 1 ? 'week' : 'weken'}</b><div class="muted">${esc(g.why)}</div></div>`; });
  tr.warnings.forEach((w) => { h += `<div class="muted warn">${esc(w)}</div>`; });
  if (isCareful(state.health)) h += `<div class="muted">Voorzichtige opbouw door: ${esc(carefulReasons(state.health).join(', '))}.</div>`;
  h += `<details style="margin-top:10px"><summary>Waarop gebaseerd</summary>${sourcesFor(state.goal, weeks as never).map((x) => `<div class="muted">• ${esc(x)}</div>`).join('')}</details></div>`;
  h += `<div class="card"><div class="kicker">Spelregels</div>${rulesFor(state.goal, f).map(([t, d]) => `<div style="margin-top:8px"><b>${esc(t)}</b><div class="muted">${esc(d)}</div></div>`).join('')}</div>`;
  return h;
}

// ---- form state (survives re-renders; text inputs are read back before every render) ----
const num = (t: unknown) => { const n = parseFloat(String(t ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
type Form = Record<string, string> & { kind?: string; rkm?: string };
let form: Form = {};
let formMsg = '';
function snap() { document.querySelectorAll<HTMLInputElement>('[data-f]').forEach((el) => { form[el.dataset.f!] = el.value; }); }
function restore() { document.querySelectorAll<HTMLInputElement>('[data-f]').forEach((el) => { const v = form[el.dataset.f!]; if (v !== undefined) el.value = v; }); }
const inp = (k: string, label: string, ph = '', type = 'text') => `<label class="field">${esc(label)}<input data-f="${k}" type="${type}" placeholder="${esc(ph)}" inputmode="${type === 'text' ? 'decimal' : 'text'}"></label>`;
const toggles = (items: { id: string; label: string }[], on: (id: string) => boolean, attr: string, small = false) =>
  `<div class="wrap">${items.map((i) => pill(i.label, `data-${attr}="${esc(i.id)}"`, `${on(i.id) ? 'active' : ''} ${small ? 'small' : ''}`)).join('')}</div>`;

const healthBlock = (health: { level: string; complaints: string[]; medical: boolean; age?: number }, a: { level: string; compl: string; med: string }) => {
  let h = `<div class="label">Loopervaring</div>${toggles(LEVELS, (id) => health.level === id, a.level)}<div class="muted">${esc(LEVELS.find((l) => l.id === health.level)?.hint ?? '')}</div>`;
  h += `<div class="label">Klachten</div>${toggles(COMPLAINTS, (id) => health.complaints.includes(id), a.compl, true)}`;
  h += `<div class="label">Heeft een arts je ooit hart- of bloeddrukproblemen genoemd, of krijg je pijn op de borst of duizeligheid bij inspanning?</div><div class="wrap">${pill('Nee', `data-${a.med}="0"`, health.medical ? '' : 'active')}${pill('Ja of onzeker', `data-${a.med}="1"`, health.medical ? 'active' : '')}</div>`;
  if (health.medical) h += `<div class="muted warn">Overleg eerst met je huisarts voor je met dit schema begint. De app maakt het voorzichtig, maar vervangt geen medisch advies.</div>`;
  if (isCareful(health as never)) h += `<div class="muted">Voorzichtig schema door: ${esc(carefulReasons(health as never).join(', '))}: langere opbouw, iets lager maximaal volume en geen harde intervallen.</div>`;
  return h;
};

function goalFields(): string {
  const kind = form.kind ?? 'custom';
  let h = `<div class="label">Doel</div>${toggles(GOAL_PRESETS.map((p) => ({ id: p.kind, label: p.label })), (id) => kind === id, 'kind', true)}`;
  h += inp('gname', 'Naam', 'bv. Stadsloop') + `<div class="row">${inp('gkm', 'Afstand (km)')}${inp('gdate', 'Wedstrijddatum', '', 'date')}</div>` + inp('gtime', 'Streeftijd (optioneel)', 'u:mm of mm:ss');
  return h;
}
function readGoal(): { goal?: Goal; error?: string } {
  snap();
  const dist = num(form.gkm), date = form.gdate ?? '', today = todayIso();
  const t = form.gtime?.trim() ? parseTime(form.gtime, dist) : undefined;
  if (!dist || dist < 1 || dist > 120) return { error: 'Kies een afstand tussen 1 en 120 km.' };
  if (!date || date <= today) return { error: 'Kies een wedstrijddatum in de toekomst.' };
  if (form.gtime?.trim() && !t) return { error: 'Streeftijd niet begrepen (bv. 3:45 of 45:00).' };
  const preset = GOAL_PRESETS.find((p) => p.kind === form.kind);
  return { goal: { raceDate: date, distanceKm: dist, kind: (form.kind as Goal['kind']) ?? 'custom', name: form.gname?.trim() || preset?.label || 'Mijn doel', targetTimeMin: t, sideRaces: [] } };
}
function choosePreset(kind: string) {
  snap(); const p = GOAL_PRESETS.find((x) => x.kind === kind)!;
  form.kind = kind; form.gkm = String(Math.round(p.km * 1000) / 1000); form.gtime = '';
  if (!form.gname || GOAL_PRESETS.some((x) => x.label === form.gname)) form.gname = p.label;
}

// ---- profile picker (Netflix style) ----
const TINTS = ['#0F3D2E', '#1E5A44', '#2E8B57', '#082A1E', '#5E6C65', '#3E5C76'];
function viewProfiles(): string {
  let h = `<div class="center"><div class="kicker">Running coach</div><h1>Wie loopt er?</h1><div class="muted">Elk profiel heeft een eigen schema, doel en gegevens.</div></div><div class="grid">`;
  meta.list.forEach((p, i) => {
    h += `<button class="tile" data-pick="${esc(p.id)}"><span class="avatar${p.id === meta.active ? ' cur' : ''}" style="background:${TINTS[i % TINTS.length]}">${esc((p.name.trim()[0] ?? '?').toUpperCase())}</span><span class="tname">${esc(p.name)}</span></button>`;
  });
  h += `<button class="tile" data-addprofile><span class="avatar add">+</span><span class="tname">Profiel toevoegen</span></button></div>`;
  if (adding) h += `<label class="field">Naam<input data-f="pname" placeholder="bv. Sam"></label>${pill('Maak profiel', 'data-createprofile', 'active')}${pill('Annuleren', 'data-canceladd', 'muted-pill')}`;
  return h;
}
let adding = false;
let menuOpen = false;
let delConfirm = false;

// ---- intake quiz: who is this person, what do they want and how ----
const QSTEPS = [['you', 'Over jou'], ['health', 'Gezondheid'], ['running', 'Loopervaring'], ['sport', 'Andere sport'], ['goal', 'Jouw doel'], ['plan', 'Planning'], ['recovery', 'Herstel'], ['summary', 'Jouw schema']] as const;
let iq: Intake = defaultIntake();
let qstep = 0;
let qFocusTouched = false;
const qPills = <T extends string | number>(field: string, items: { id: T; label: string }[], cur: (id: T) => boolean) =>
  `<div class="wrap">${items.map((x) => pill(x.label, `data-qset="${field}" data-v='${esc(JSON.stringify(x.id))}'`, `small ${cur(x.id) ? 'active' : ''}`)).join('')}</div>`;
const qTog = (field: string, items: { id: string | number; label: string }[], list: (string | number)[]) =>
  `<div class="wrap">${items.map((x) => pill(x.label, `data-qtog="${field}" data-v='${esc(JSON.stringify(x.id))}'`, `small ${list.includes(x.id) ? 'active' : ''}`)).join('')}</div>`;
const yesNo = (field: string, val: boolean, yes = 'Ja', no = 'Nee') => qPills(field, [{ id: 'no', label: no }, { id: 'yes', label: yes }], (id) => (id === 'yes') === val);
const qInp = (k: string, label: string, ph = '', type = 'text') => `<label class="field">${esc(label)}<input data-f="${k}" type="${type}" placeholder="${esc(ph)}"></label>`;

/** Text inputs of the quiz → answers. */
function readQuiz() {
  const v = (k: string) => (form[k] ?? '').trim();
  const n = (k: string) => (v(k) ? num(v(k)) : undefined);
  iq = { ...iq, age: n('qage'), heightCm: n('qheight'), weightKg: n('qweight'), weeklyKm: n('qkm') ?? 0, longestKm: n('qlong') ?? 0, raceTime: v('qrtime') || undefined,
    distanceKm: iq.goalKind === 'custom' || iq.goalKind === 'trail' ? n('qdist') ?? 0 : iq.distanceKm, elevationM: n('qelev'), goalName: v('qgname') || undefined,
    date: v('qdate') || undefined, targetTime: v('qtime') || undefined, maxHr: n('qhr') };
}
function quizForm(i: Intake) {
  form = { qage: i.age ? String(i.age) : '', qheight: i.heightCm ? String(i.heightCm) : '', qweight: i.weightKg ? String(i.weightKg) : '', qkm: i.weeklyKm ? String(i.weeklyKm) : '', qlong: i.longestKm ? String(i.longestKm) : '',
    qrtime: i.raceTime ?? '', qdist: String(i.distanceKm), qelev: i.elevationM ? String(i.elevationM) : '', qgname: i.goalName ?? '', qdate: i.date ?? '', qtime: i.targetTime ?? '', qhr: i.maxHr ? String(i.maxHr) : '' };
}

function viewQuiz(): string {
  readQuiz();
  const today = todayIso();
  const [id, title] = QSTEPS[qstep];
  const a = analyzeIntake(iq, today);
  const who = meta.list.length > 1 ? `${meta.list.find((p) => p.id === meta.active)?.name ?? ''} · ` : '';
  let h = `<div class="kicker">${esc(who)}Stap ${qstep + 1} van ${QSTEPS.length}</div><div class="bar"><i style="width:${((qstep + 1) / QSTEPS.length) * 100}%"></i></div><h1>${esc(title)}</h1>`;
  if (id === 'you') {
    h += `<div class="muted">Een paar vragen om een schema te maken dat bij jou past: wie je bent, wat je wil en hoe je er wil geraken. Alles blijft op dit toestel.</div>`;
    h += qInp('qage', 'Leeftijd', 'bv. 34') + `<div class="row">${qInp('qheight', 'Lengte (cm, optioneel)', 'bv. 175')}${qInp('qweight', 'Gewicht (kg, optioneel)', 'bv. 70')}</div>`;
    const bmi = bmiOf(iq);
    h += `<div class="muted">Enkel om je opbouw veilig te houden: bij een BMI boven 30 is een tragere start verstandig (DANO-RUN).${bmi ? ` Jouw BMI: ${bmi.toFixed(1)}.` : ''}</div>`;
  } else if (id === 'health') {
    h += `<div class="muted">De PAR-Q+, de internationale gezondheidscheck. Een “ja” betekent niet dat je niet mag lopen, wel dat je eerst even met je arts praat.</div>`;
    PARQ.forEach((q, k) => { h += `<div class="card small"><b>${esc(q)}</b>${qPills('parq' + k, [{ id: 'no', label: 'Nee' }, { id: 'yes', label: 'Ja' }], (x) => (x === 'yes') === iq.parq[k])}</div>`; });
    if (a.parqYes) h += `<div class="muted warn">Overleg eerst met je huisarts voor je start.</div>`;
    h += `<div class="label">Blessures in de voorbije 12 maanden</div>${qTog('injuries', COMPLAINTS, iq.injuries)}`;
    if (iq.injuries.length) h += `<div class="label">Heb je daar nu nog last van?</div>${qTog('injuryNow', COMPLAINTS.filter((c) => iq.injuries.includes(c.id)), iq.injuryNow)}`;
  } else if (id === 'running') {
    h += `<div class="label">Hoe lang loop je al?</div>${qPills('experience', EXPERIENCE, (x) => iq.experience === x)}`;
    h += `<div class="label">Hoe lang kan je nu aan één stuk lopen?</div>${qPills('continuous', CONTINUOUS.map((c) => ({ id: c.min, label: c.label })), (x) => iq.continuous === x)}`;
    h += `<div class="muted">${iq.continuous < 30 ? 'Dan start je met Start to Run: afwisselend lopen en wandelen tot je 30 minuten aan één stuk loopt.' : 'Mooi, dan bouwen we verder op wat je al doet.'}</div>`;
    if (iq.continuous >= 30) {
      h += `<div class="label">Hoe vaak loop je nu per week?</div>${qPills('sessions', [1, 2, 3, 4, 5, 6].map((k) => ({ id: k, label: `${k}×` })), (x) => iq.sessions === x)}`;
      h += `<div class="row">${qInp('qkm', 'Km per week (laatste 4 wk)', 'bv. 20')}${qInp('qlong', 'Langste loop (km)', 'bv. 8')}</div>`;
      h += `<div class="label">Recente wedstrijd of test (optioneel)</div>${qPills('raceKm', [{ id: 5, label: '5 km' }, { id: 10, label: '10 km' }, { id: 21.0975, label: 'Halve' }, { id: 42.195, label: 'Marathon' }], (x) => iq.raceKm === x)}${qInp('qrtime', 'Tijd', 'bv. 27:30 of 1:55:00')}`;
    }
  } else if (id === 'sport') {
    h += `<div class="muted">Andere sporten geven je al een conditiebasis.</div><div class="label">Wat doe je nog?</div>${qTog('otherSport', SPORTS, iq.otherSport)}`;
    if (iq.otherSport.length) h += `<div class="label">Hoeveel uur per week samen?</div>${qPills('otherHours', [1, 2, 3, 5, 8].map((x) => ({ id: x, label: x === 8 ? '8+ u' : `${x} u` })), (x) => iq.otherHours === x)}`;
  } else if (id === 'goal') {
    h += `<div class="label">Wat wil je bereiken?</div>${qPills('goalKind', GOAL_PRESETS.map((p) => ({ id: p.kind, label: p.label })), (x) => iq.goalKind === x)}`;
    if (iq.goalKind === 'custom' || iq.goalKind === 'trail') h += `<div class="row">${qInp('qdist', 'Afstand (km)')}${iq.goalKind === 'trail' ? qInp('qelev', 'Hoogtemeters (D+)', 'bv. 500') : ''}</div>`;
    h += qInp('qgname', 'Naam (optioneel)', GOAL_PRESETS.find((p) => p.kind === iq.goalKind)?.label ?? '');
    h += `<div class="label">Wanneer?</div>${qPills('dateMode', [{ id: 'auto', label: 'Kies voor mij' }, ...(iq.goalKind !== 'start' ? [{ id: 'date', label: 'Ik heb een datum' }] : [])], (x) => iq.dateMode === x)}`;
    if (iq.dateMode === 'date') h += qInp('qdate', 'Datum', '', 'date');
    if (iq.goalKind !== 'start') {
      h += `<div class="label">Wat is je ambitie?</div>${qPills('ambition', [{ id: 'finish', label: 'Uitlopen' }, { id: 'time', label: 'Een bepaalde tijd' }, { id: 'fast', label: 'Zo snel mogelijk' }], (x) => iq.ambition === x)}`;
      if (iq.ambition === 'time') h += qInp('qtime', 'Streeftijd', iq.distanceKm >= 15 ? 'u:mm, bv. 1:59' : 'mm:ss, bv. 55:00');
    }
  } else if (id === 'plan') {
    h += `<div class="label">Hoeveel keer per week wil je lopen?</div>${qPills('runDays', [2, 3, 4, 5, 6].map((k) => ({ id: k, label: `${k}×` })), (x) => iq.runDays === x)}`;
    if (iq.continuous < 30 && iq.runDays > 3) h += `<div class="muted">Tijdens Start to Run loop je 3× per week; daarna gebruikt het schema je ${iq.runDays} dagen.</div>`;
    h += `<div class="label">Op welke dagen kan je lopen?</div>${qTog('weekdays', ORDER.map((d) => ({ id: d, label: weekdayShort(d) })), iq.weekdays)}<div class="muted">De lange loop valt op je laatste loopdag van de week.</div>`;
    h += `<div class="label">Krachttraining</div>${qPills('strengthPerWeek', [0, 1, 2, 3].map((k) => ({ id: k, label: k === 0 ? 'Geen' : `${k}× per week` })), (x) => iq.strengthPerWeek === x)}`;
    if (iq.strengthPerWeek > 0) h += `<div class="label">Waarop wil je focussen?</div>${qTog('focus', STRENGTH_FOCUS, iq.focus)}`;
  } else if (id === 'recovery') {
    h += `<div class="muted">Wie weinig slaapt of veel stress heeft, bouwt beter iets trager op.</div>`;
    h += `<div class="label">Hoeveel slaap je gemiddeld?</div>${qPills('sleep', [...SLEEP], (x) => iq.sleep === x)}<div class="label">Stress (werk, thuis)</div>${qPills('stress', [...STRESS], (x) => iq.stress === x)}`;
    h += `<div class="label">Fysiek zwaar werk?</div>${yesNo('physicalJob', iq.physicalJob)}<div class="label">Loop je met een hartslagmeter of sporthorloge?</div>${yesNo('hrWatch', iq.hrWatch)}`;
    h += `<div class="muted">${iq.hrWatch ? 'Dan sturen we rustige lopen op hartslag.' : 'Geen probleem: je loopt op gevoel (praattempo, pittig, hard).'}</div>`;
    if (iq.hrWatch) h += qInp('qhr', 'Max. hartslag (optioneel, indien gemeten)', `schatting ${a.maxHr}`);
  } else {
    h += `<div class="card dark"><div class="kicker light">Dit ben jij</div><div class="huge">${esc(a.levelLabel)}</div><div class="light">${iq.age ? `${iq.age} jaar · ` : ''}${iq.continuous < 30 ? 'start met lopen en wandelen' : `${iq.weeklyKm} km per week · langste ${iq.longestKm} km`}</div>`;
    h += `<div class="light" style="margin-top:8px">Doel: ${esc(a.goal.name ?? '')} · ${esc(prettyDate(a.goal.raceDate))}${a.goal.targetTimeMin ? ` · ${fmtGoalTime(a.goal.targetTimeMin, a.goal.distanceKm)}` : ''}</div></div>`;
    h += `<div class="kicker" style="margin-top:14px">Jouw traject · ${a.track.segments.reduce((x, g) => x + g.weeks, 0)} weken</div>`;
    a.track.segments.forEach((g, k) => { h += `<div class="card small"><b>${k + 1}. ${esc(g.label)} · ${g.weeks} ${g.weeks === 1 ? 'week' : 'weken'}</b><div class="muted">${esc(g.why)}</div></div>`; });
    a.track.warnings.forEach((w) => { h += `<div class="muted warn">${esc(w)}</div>`; });
    if (a.careful) h += `<div class="card small"><b>Voorzichtige opbouw</b><div class="muted">Door ${esc(a.reasons.join(', '))} stijgt je volume trager, blijft de piek lager en zijn er geen harde intervallen.</div></div>`;
    if (a.parqYes) h += `<div class="muted warn">Je beantwoordde een gezondheidsvraag met ja: praat eerst met je huisarts voor je start.</div>`;
    h += pill('Bouw mijn schema', 'data-qfinish', 'active') + `<div class="muted" style="margin-top:10px">Een schema volgens gangbare trainingsplannen, geen vervanging van een coach of arts.</div>`;
  }
  const problem = stepProblem(id, iq, today);
  if (problem && formMsg) h += `<div class="muted warn">${esc(problem)}</div>`;
  h += `<div class="row" style="margin-top:16px">${qstep > 0 ? pill('‹ Terug', 'data-qback', '') : ''}${id !== 'summary' ? pill('Volgende ›', 'data-qnext', 'active') : ''}</div>`;
  if (state.onboarded && qstep === 0) h += `<a class="pill muted-pill" href="${link('doel')}">Annuleren</a>`;
  return h;
}

function quizClick(d: DOMStringMap): boolean {
  const val = () => JSON.parse(d.v ?? 'null');
  if (d.qset) {
    const f = d.qset; let v = val();
    if (f.startsWith('parq')) { const k = Number(f.slice(4)); iq = { ...iq, parq: iq.parq.map((x, j) => (j === k ? v === 'yes' : x)) }; }
    else {
      if (f === 'physicalJob' || f === 'hrWatch') v = v === 'yes';
      if (f === 'raceKm' && iq.raceKm === v) v = undefined;
      iq = { ...iq, [f]: v };
      if (f === 'goalKind') { const p = GOAL_PRESETS.find((x) => x.kind === v)!; iq = { ...iq, distanceKm: p.km, ...(v === 'start' ? { dateMode: 'auto', ambition: 'finish' } : {}) }; form.qdist = String(p.km); }
    }
    render(); return true;
  }
  if (d.qtog) {
    const f = d.qtog as 'injuries' | 'injuryNow' | 'otherSport' | 'weekdays' | 'focus'; const v = val();
    const list = iq[f] as (string | number)[];
    iq = { ...iq, [f]: list.includes(v) ? list.filter((x) => x !== v) : [...list, v] };
    if (f === 'injuries') iq.injuryNow = iq.injuryNow.filter((x) => iq.injuries.includes(x));
    if (f === 'otherSport' && iq.otherSport.length && !iq.otherHours) iq.otherHours = 2;
    if (f === 'focus') qFocusTouched = true;
    if ((f === 'injuries' || f === 'injuryNow') && !qFocusTouched) iq.focus = focusFor(iq.injuryNow.length ? iq.injuryNow : iq.injuries);
    render(); return true;
  }
  if (d.qnext !== undefined) { readQuiz(); if (stepProblem(QSTEPS[qstep][0], iq, todayIso())) { formMsg = 'x'; } else { formMsg = ''; qstep++; } render(); return true; }
  if (d.qback !== undefined) { formMsg = ''; qstep = Math.max(0, qstep - 1); render(); return true; }
  if (d.qfinish !== undefined) {
    readQuiz();
    state = { ...state, ...intakeToProfile(iq, todayIso()) } as Stored;
    save(); form = {}; formMsg = ''; qstep = 0; location.hash = 'vandaag'; render(); return true;
  }
  return false;
}
function startQuiz() { iq = state.intake ? { ...state.intake } : defaultIntake(); qstep = 0; qFocusTouched = !!state.intake; quizForm(iq); formMsg = ''; }

const SECTIONS: Record<string, string> = { doel: 'Doel', loopdagen: 'Loopdagen', kracht: 'Krachttraining', gezondheid: 'Gezondheid', gegevens: 'Mijn gegevens', profiel: 'Profiel' };
const row = (id: string, title: string, value: string) => `<a class="srow" href="${link('doel-' + id)}"><span><span class="stitle">${esc(title)}</span><span class="sval">${esc(value)}</span></span><span class="chev">›</span></a>`;

/** Overview only: the hero plus one row per setting; each row opens its own view (#doel-<sectie>). */
function viewGoal(): string {
  const { avail, goal } = state;
  const real = realisticTimeMin(state.vdot, goal.distanceKm, state.weeklyKm, state.longestRunKm);
  const big = goal.kind === 'start' ? '30 min lopen' : goal.targetTimeMin ? fmtGoalTime(goal.targetTimeMin, goal.distanceKm) : goal.ambition === 'finish' ? 'Uitlopen' : '—';
  let h = `<div class="kicker pr">Jouw doel</div><h1>Doel</h1><div class="card dark"><div class="light">${esc(goal.name ?? '')}</div><div class="huge">${esc(big)}</div>`;
  h += `<div class="light">${Math.round(goal.distanceKm * 10) / 10} km · ${esc(prettyDate(goal.raceDate))} · nog ${Math.max(0, daysUntil(goal.raceDate))} dagen</div>`;
  if (goal.kind !== 'start' && (state.health.continuousMin ?? 60) >= 30) h += `<div class="light">Berekend potentieel: ${fmtGoalTime(real, goal.distanceKm)} (zuiver ${fmtGoalTime(predictTimeMin(state.vdot, goal.distanceKm * 1000), goal.distanceKm)})</div>`;
  h += `</div><a class="srow" href="${link('intake')}"><span><span class="stitle">Mijn intake</span><span class="sval">${esc(intakeSummary(!!state.intake, plan().weeks))}</span></span><span class="chev">›</span></a>`;
  h += row('doel', 'Doel', goalSummary(goal)) + row('loopdagen', 'Loopdagen', runDaysSummary(avail)) + row('kracht', 'Krachttraining', strengthSummary(avail));
  h += row('gezondheid', 'Gezondheid en niveau', healthSummary(state.health)) + row('gegevens', 'Mijn gegevens', dataSummary(state.hrWatch === false ? undefined : state.maxHr, state.weeklyKm, state.longestRunKm));
  h += row('profiel', 'Profiel', meta.list.find((p) => p.id === meta.active)?.name ?? '');
  return h;
}

function viewGoalSection(sec: string): string {
  const { avail, goal } = state;
  let h = `<a class="pill back" href="${link('doel')}">‹ Doel</a><div class="kicker" style="margin-top:14px">Instelling</div><h1>${esc(SECTIONS[sec] ?? 'Niet gevonden')}</h1>`;
  const msg = formMsg ? `<div class="muted warn">${esc(formMsg)}</div>` : '';
  if (sec === 'doel') {
    h += `<div class="muted">Het schema wordt opnieuw opgebouwd rond dit doel.</div>${goalFields()}${msg}${pill('Doel opslaan en schema bouwen', 'data-savegoal', 'active')}`;
  } else if (sec === 'loopdagen') {
    h += `<div class="label">Hoe vaak per week?</div><div class="wrap">${[2, 3, 4, 5].map((n) => pill(`${n}× per week`, `data-maxrun="${n}"`, avail.maxRunDays === n ? 'active' : '')).join('')}</div>`;
    if ((avail.maxRunDays ?? 5) <= 2 && goal.distanceKm >= 21) h += `<div class="muted warn">Met 2 loopdagen is dit doel erg ambitieus. Het schema blijft veilig, maar overweeg 3 of meer dagen.</div>`;
    h += `<div class="label">Op welke dagen kan je lopen?</div><div class="muted">Het schema kiest er maximaal ${avail.maxRunDays} van.</div><div class="wrap">${ORDER.map((d) => pill(weekdayShort(d), `data-day="${d}"`, avail.runDays.includes(d) ? 'active' : '')).join('')}</div>`;
    h += `<div class="label">Vrij of vakantie</div><div class="muted">Geen training in deze periodes (ook Kerst en Nieuwjaar).</div>`;
    avail.unavailable.forEach((r, i) => { h += `<div class="card small split"><span>${esc(r.from)} → ${esc(r.to)}</span><button class="link danger" data-delvac="${i}">Verwijder</button></div>`; });
    h += `<div class="row"><label class="field">Van<input type="date" id="vac-from"></label><label class="field">Tot<input type="date" id="vac-to"></label></div>${pill('Periode toevoegen', 'data-addvac', '')}`;
  } else if (sec === 'kracht') {
    const sp = avail.strengthPerWeek ?? 2, cur = (avail.strengthFocus ?? DEFAULT_FOCUS) as string[];
    h += `<div class="label">Hoe vaak per week?</div><div class="wrap">${[0, 1, 2, 3].map((n) => pill(n === 0 ? 'Geen' : `${n}× per week`, `data-strength="${n}"`, sp === n ? 'active' : '')).join('')}</div>`;
    h += sp > 0 ? `<div class="label">Waarop focus je?</div>${toggles(STRENGTH_FOCUS, (id) => cur.includes(id), 'sfocus', true)}` : `<div class="muted">Er staan geen krachtsessies in je schema.</div>`;
  } else if (sec === 'gezondheid') {
    h += `<div class="muted">Het schema past zich hieraan aan en wordt direct herberekend.</div>` + healthBlock(state.health, { level: 'hlevel', compl: 'hcompl', med: 'hmed' });
  } else if (sec === 'gegevens') {
    const z = hrZones(state.maxHr);
    h += `<div class="card"><div>Conditiescore (VDOT): ${state.vdot.toFixed(1)}</div><div>Rustig = zone 2: ${z.z2[0]}–${z.z2[1]} bpm</div></div>`;
    h += `<div class="row">${inp('dhr', 'Max. hartslag')}${inp('dwk', 'Km per week')}${inp('dlr', 'Langste loop')}</div>${msg}${pill('Opslaan', 'data-savedata', 'active')}`;
  } else if (sec === 'profiel') {
    h += `${inp('rname', 'Naam van dit profiel')}${pill('Hernoemen', 'data-rename', '')}`;
    h += delConfirm ? pill('Ja, wis dit profiel definitief', 'data-delprofile2', 'muted-pill') : pill('Wis dit profiel', 'data-delprofile', 'muted-pill');
  }
  return h;
}

function findTraining(h: string): Placed | undefined {
  const m = /^training-(\d{4}-\d{2}-\d{2})-(\w+)$/.exec(h);
  if (!m) return undefined;
  return Object.values(plan().byDate).flat().find((s) => s.origDate === m[1] && s.type === m[2]);
}

function viewTraining(h: string): string {
  const x = findTraining(h);
  let out = `<a class="pill back" href="${link('vandaag')}">‹ Terug</a>`;
  if (!x) return out + '<h1>Training niet gevonden</h1>';
  out += `<div class="kicker">${esc(prettyDate(x.date))}</div><h1>${esc(x.type === 'strength' ? x.note : TYPE_LABEL[x.type])}</h1>`;
  if (x.type !== 'strength') {
    out += `<div class="row wrap-row">${statTile(x.type === 'runwalk' ? 'Duur' : 'Afstand', amountText(x))}${statTile('Tempo (indicatief)', paceText(x))}${statTile('Hartslag', hrText(x, maxHrNow()))}${statTile('Soort', TYPE_LABEL[x.type])}</div><p>${esc(x.note)}</p>`;
    if ((x.type === 'easy' || x.type === 'long') && maxHrNow()) out += `<p>Hartslag gaat voor tempo: voel je dat je boven het plafond komt, loop dan trager.</p>`;
  }
  if (x.exercises) out += `<div class="card">${x.exercises.map((e) => `<div>• ${esc(e)}</div>`).join('')}</div>`;
  const prev = fbs().find((f) => f.date === x.date && f.type === x.type);
  if (prev) out += `<div class="card small muted">Feedback: inspanning ${prev.rpe}/10, vermoeidheid ${prev.fatigue}/5${prev.pain.length ? ', pijn: ' + esc(prev.pain.join(', ')) : ''}</div>`;
  out += `<a class="pill active" style="margin-top:20px" href="${link(`feedback-${x.origDate}-${x.type}`)}">Feedback na de training</a>`;
  return out;
}

function viewFeedback(h: string): string {
  const m = /^feedback-(\d{4}-\d{2}-\d{2})-(\w+)$/.exec(h)!;
  let out = `<h1>Hoe ging het?</h1><div class="muted">${esc(prettyDate(m[1]))}</div>`;
  out += `<div class="label">Inspanning (1 = heel licht, 10 = maximaal)</div><div class="wrap">${Array.from({ length: 10 }, (_, i) => i + 1).map((n) => pill(String(n), `data-rpe="${n}"`, `num ${fb.rpe === n ? 'active' : ''}`)).join('')}</div>`;
  out += `<div class="label">Vermoeidheid (1 = fris, 5 = kapot)</div><div class="wrap">${[1, 2, 3, 4, 5].map((n) => pill(String(n), `data-fat="${n}"`, `num ${fb.fatigue === n ? 'active' : ''}`)).join('')}</div>`;
  out += `<div class="label">Pijntjes</div><div class="wrap">${PARTS.map((p) => pill(p, `data-pain="${p}"`, fb.pain.includes(p) ? 'active' : '')).join('')}</div>`;
  out += `<textarea id="fb-note" placeholder="Notitie (optioneel)"></textarea>`;
  out += `<button class="pill active" data-savefb="${m[1]}|${m[2]}" style="margin-top:16px">Opslaan</button><a class="pill" style="margin-top:10px" href="${link(`training-${m[1]}-${m[2]}`)}">Annuleren</a>`;
  return out;
}

function render() {
  const h = location.hash.replace(/^#/, '') || 'vandaag';
  const app = document.getElementById('app')!;
  if (!picked) { app.innerHTML = `<main>${viewProfiles()}</main>`; restore(); return; }
  if (!state.onboarded || h === 'intake') { app.innerHTML = `<main>${viewQuiz()}</main>`; restore(); window.scrollTo(0, 0); return; }
  let body: string;
  if (h.startsWith('training-')) body = viewTraining(h);
  else if (h.startsWith('feedback-')) body = viewFeedback(h);
  else if (h === 'week') body = viewWeek();
  else if (h === 'doel') body = viewGoal();
  else if (h.startsWith('doel-')) body = viewGoalSection(h.slice(5));
  else body = viewToday();
  const tab = h === 'week' ? 'week' : h.startsWith('doel') ? 'doel' : 'vandaag';
  const tabs = ['vandaag', 'week', 'doel'].map((t) => `<a href="${link(t)}" class="${tab === t ? 'on' : ''}">${t[0].toUpperCase() + t.slice(1)}</a>`).join('');
  const me = meta.list.findIndex((p) => p.id === meta.active);
  const nm = meta.list[me]?.name ?? '';
  const avatar = `<button class="avatarbtn" data-menu aria-label="Profiel ${esc(nm)}, wissel profiel" style="background:${TINTS[Math.max(0, me) % TINTS.length]}">${esc((nm.trim()[0] ?? '?').toUpperCase())}</button>`;
  const menu = menuOpen ? `<div class="menuwrap" data-closemenu><div class="menu"><div class="kicker">${esc(nm)}</div>${pill('Wissel profiel', 'data-openpicker', 'active')}${pill('Annuleren', 'data-closemenu', 'muted-pill')}</div></div>` : '';
  app.innerHTML = `${avatar}<main>${body}</main><nav>${tabs}</nav>${menu}`;
  restore();
  if ((h === 'doel-doel' || h === 'doel-gegevens') && form.gname === undefined) { initGoalForm(); restore(); }
  if (h === 'doel-profiel' && form.rname === undefined) { form.rname = nm; restore(); }
  window.scrollTo(0, 0);
}

function initGoalForm() {
  const g = state.goal;
  form = { kind: g.kind ?? 'custom', gname: g.name ?? '', gkm: String(Math.round(g.distanceKm * 1000) / 1000), gdate: g.raceDate, gtime: g.targetTimeMin ? fmtGoalTime(g.targetTimeMin, g.distanceKm) : '', dhr: String(state.maxHr), dwk: String(state.weeklyKm), dlr: String(state.longestRunKm) };
}
function setAvail(patch: Partial<Availability>) { state.avail = { ...state.avail, ...patch }; save(); render(); }

document.addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
  if (!t) return;
  const d = t.dataset;
  snap();
  const tog = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const hs = (patch: Partial<Stored['health']>) => { state.health = { ...state.health, ...patch }; save(); render(); };
  if (quizClick(d)) return;
  if (d.pick) {
    if (d.pick !== meta.active) loadProfile(d.pick);
    picked = true; form = {}; formMsg = ''; if (!state.onboarded) startQuiz();
    if (location.hash) location.hash = 'vandaag'; render();
  }
  else if (d.addprofile !== undefined) { adding = true; render(); }
  else if (d.canceladd !== undefined) { adding = false; render(); }
  else if (d.createprofile !== undefined) {
    const id = newId();
    meta = { ...meta, list: [...meta.list, { id, name: (form.pname ?? '').trim() || 'Nieuw profiel' }] };
    loadProfile(id, neutralData(todayIso()));
    adding = false; picked = true; form = {}; formMsg = ''; startQuiz(); location.hash = 'vandaag'; render();
  }
  else if (d.menu !== undefined) { menuOpen = true; render(); }
  else if (d.closemenu !== undefined) { menuOpen = false; render(); }
  else if (d.rename !== undefined) { meta = { ...meta, list: meta.list.map((p) => (p.id === meta.active ? { ...p, name: (form.rname ?? '').trim() || p.name } : p)) }; saveMeta(); render(); }
  else if (d.openpicker !== undefined) { picked = false; delConfirm = false; menuOpen = false; render(); }
  else if (d.delprofile !== undefined) { delConfirm = true; render(); }
  else if (d.delprofile2 !== undefined) {
    store.del(keyOf(meta.active));
    const rest = meta.list.filter((p) => p.id !== meta.active);
    meta = { ...meta, list: rest.length ? rest : [{ id: 'main', name: 'Mijn profiel' }] };
    loadProfile(meta.list[0].id, rest.length ? undefined : neutralData(todayIso()));
    delConfirm = false; picked = false; render();
  }
  else if (d.kind) { choosePreset(d.kind); render(); }
  else if (d.savegoal !== undefined) {
    const g = readGoal();
    if (!g.goal) { formMsg = g.error ?? ''; render(); return; }
    formMsg = '';
    state = { ...state, goal: g.goal, goalHistory: [state.goal, ...state.goalHistory].slice(0, 10), moves: {}, planStart: todayIso() }; save(); location.hash = 'doel';
  }
  else if (d.savedata !== undefined) {
    if (num(form.dhr) < 120 || num(form.dhr) > 230 || num(form.dwk) < 0 || num(form.dlr) < 0) { formMsg = 'Controleer hartslag (120–230), weekkilometers en langste loop.'; render(); return; }
    formMsg = ''; state = { ...state, maxHr: Math.round(num(form.dhr)), weeklyKm: num(form.dwk), longestRunKm: num(form.dlr) }; save(); location.hash = 'doel';
  }
  else if (d.hlevel) hs({ level: d.hlevel as never });
  else if (d.hcompl) hs({ complaints: tog(state.health.complaints, d.hcompl) });
  else if (d.hmed !== undefined) hs({ medical: d.hmed === '1' });
  else if (d.sfocus) {
    const cur = (state.avail.strengthFocus ?? DEFAULT_FOCUS) as string[];
    if (cur.includes(d.sfocus) && cur.length <= 1) return;
    setAvail({ strengthFocus: tog(cur, d.sfocus) as never });
  }
  else if (d.day !== undefined) {
    const day = Number(d.day); const has = state.avail.runDays.includes(day);
    if (has && state.avail.runDays.length <= 1) return;
    setAvail({ runDays: has ? state.avail.runDays.filter((x) => x !== day) : [...state.avail.runDays, day] });
  }
  else if (d.maxrun) setAvail({ maxRunDays: Number(d.maxrun) });
  else if (d.strength) setAvail({ strengthPerWeek: Number(d.strength) });
  else if (d.delvac) setAvail({ unavailable: state.avail.unavailable.filter((_, i) => i !== Number(d.delvac)) });
  else if (d.addvac !== undefined) {
    const from = (document.getElementById('vac-from') as HTMLInputElement).value, to = (document.getElementById('vac-to') as HTMLInputElement).value;
    if (from && to && to >= from) setAvail({ unavailable: [...state.avail.unavailable, { from, to }] });
  }
  else if (d.move) { const [date, i] = d.move.split('|'); moving = (plan().byDate[date] ?? [])[Number(i)] ?? null; render(); }
  else if (d.moveto && moving) { state.moves = { ...state.moves, [`${moving.origDate}|${moving.type}`]: d.moveto }; moving = null; save(); render(); }
  else if (d.cancelMove !== undefined) { moving = null; render(); }
  else if (d.rpe) { fb.rpe = Number(d.rpe); keepNote(); }
  else if (d.fat) { fb.fatigue = Number(d.fat); keepNote(); }
  else if (d.pain) { fb.pain = fb.pain.includes(d.pain) ? fb.pain.filter((x) => x !== d.pain) : [...fb.pain, d.pain]; keepNote(); }
  else if (d.savefb) {
    const [date, type] = d.savefb.split('|');
    const note = (document.getElementById('fb-note') as HTMLTextAreaElement)?.value ?? '';
    state.feedback = [...fbs().filter((f) => !(f.date === date && f.type === type)), { date, type, ...fb, note }] as unknown as Stored['feedback'];
    fb = { rpe: 5, fatigue: 3, pain: [] }; save(); location.hash = `training-${date}-${type}`;
  }
});
function keepNote() {
  const el = document.getElementById('fb-note') as HTMLTextAreaElement | null; const v = el?.value ?? '';
  render(); const n = document.getElementById('fb-note') as HTMLTextAreaElement | null; if (n) n.value = v;
}

window.addEventListener('hashchange', () => {
  moving = null;
  if (location.hash.slice(1) === 'intake') startQuiz();
  else if (!/^(training|feedback)-/.test(location.hash.slice(1))) form = {};
  render();
});
render();
