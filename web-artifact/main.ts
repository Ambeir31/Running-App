import { buildPlan } from '../src/domain/planner';
import { fmtTime, predictTimeMin, realisticMarathonMin, vdotFromRace } from '../src/domain/fitness';
import { hrZones } from '../src/domain/hrzones';
import { Availability, Goal, Session } from '../src/domain/types';
import { daysUntil, prettyDate, toIso, todayIso, weekdayShort } from '../src/lib/dates';
import { hrText, paceText, TYPE_LABEL } from '../src/lib/describe';

interface Feedback { date: string; type: string; rpe: number; fatigue: number; pain: string[]; note: string }
interface Stored { goal: Goal; avail: Availability; maxHr: number; weeklyKm: number; longestRunKm: number; vdot: number; moves: Record<string, string>; feedback: Feedback[] }
type Placed = Session & { origDate: string };

const KEY = 'running-coach/v1';
const DEFAULTS: Stored = {
  goal: { raceDate: '2027-03-21', distanceKm: 42.195, name: 'Marathon Gent', targetTimeMin: 225, sideRaces: [{ date: '2026-12-27', name: 'Trailrun Bastenaken', km: 18, priority: 'B' }] },
  avail: { runDays: [0, 1, 2, 3, 4, 5, 6], unavailable: [], maxRunDays: 4, strengthPerWeek: 2 },
  maxHr: 198, weeklyKm: 35, longestRunKm: 17, vdot: vdotFromRace(8360, 35.5), moves: {}, feedback: [],
};

// localStorage may be missing or throw in a sandboxed frame: fall back to memory.
let memory: string | null = null;
function load(): Stored {
  try {
    const raw = localStorage.getItem(KEY) ?? memory;
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return { ...DEFAULTS };
}
let state: Stored = load();
function save() {
  const raw = JSON.stringify(state);
  memory = raw;
  try { localStorage.setItem(KEY, raw); } catch { /* ignore */ }
}

const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const ORDER = [1, 2, 3, 4, 5, 6, 0];
const PARTS = ['Kuit', 'Scheen', 'Enkel', 'Knie', 'Heup', 'Rug', 'Voet'];
let moving: Placed | null = null;
let fb = { rpe: 5, fatigue: 3, pain: [] as string[] };

function plan() {
  const weeks = buildPlan(state.goal, { weeklyKm: state.weeklyKm, longestRunKm: state.longestRunKm, vdot: state.vdot, maxHr: state.maxHr }, state.avail, todayIso());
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

function sessionTitle(x: Placed) { return x.type === 'strength' ? x.note : x.km ? `${x.km} km` : x.note; }

function viewToday(): string {
  const { weeks, byDate } = plan();
  const today = todayIso();
  const todays = byDate[today] ?? [];
  const upcoming = Object.keys(byDate).filter((d) => d > today).sort().slice(0, 6);
  const run = todays.find((x) => x.type !== 'strength');
  let h = `<div class="kicker">${esc(state.goal.name)} · nog ${daysUntil(state.goal.raceDate)} dagen</div><h1>Training van vandaag</h1><div class="muted">${esc(prettyDate(today))}</div>`;
  if (!todays.length) h += `<div class="card"><h2>Rustdag</h2><div class="muted">Geen training gepland. Herstel is ook training.</div></div>`;
  todays.forEach((x) => {
    h += `<div class="card dark"><div class="kicker light">${esc(TYPE_LABEL[x.type])}</div><div class="big">${esc(sessionTitle(x))}</div>`;
    if (x.type !== 'strength') h += `<div class="row">${statTile('Tempo (indicatief)', paceText(x), true)}${statTile('Hartslag', hrText(x), true)}</div>`;
    if (x.exercises) h += `<div class="light" style="margin-top:12px">${x.exercises.length} oefeningen</div>`;
    h += `<div class="stack"><a class="pill light-btn" href="${link(typeKey(x))}">Bekijk training</a>`;
    if (x.type !== 'strength') h += `<button class="pill on-dark" disabled>Route maken (binnenkort)</button>`;
    h += `</div></div>`;
  });
  if (run) h += `<a class="pill" style="margin-top:16px" href="${link(`feedback-${today}-${run.type}`)}">Hoe ging het? Feedback geven</a>`;
  if (weeks[0]) h += `<div class="kicker" style="margin-top:28px">Deze week · doel ${weeks[0].targetKm} km</div>`;
  upcoming.forEach((d) => {
    h += `<div class="card small"><div class="day">${esc(prettyDate(d))}</div><div class="muted">${esc(byDate[d].map((x) => (x.type === 'strength' ? 'Kracht' : `${TYPE_LABEL[x.type]} ${x.km} km`)).join(' + '))}</div></div>`;
  });
  return h;
}

function viewWeek(): string {
  const { weeks, byDate } = plan();
  const today = todayIso();
  const week = weeks.find((w) => w.start <= today && today < toIso(new Date(new Date(w.start + 'T00:00:00Z').getTime() + 7 * 86400000))) ?? weeks[0];
  const days = Array.from({ length: 7 }, (_, i) => new Date(new Date(week.start + 'T00:00:00Z').getTime() + i * 86400000).toISOString().slice(0, 10));
  let h = `<h1>Week</h1><div class="muted">${esc(week.phase)} · doel ${week.targetKm} km</div>`;
  days.forEach((d) => {
    h += `<div class="card small"><div class="day">${esc(prettyDate(d))}</div>`;
    const list = byDate[d] ?? [];
    if (!list.length) h += `<div class="muted">Rust</div>`;
    list.forEach((x, i) => {
      h += `<div class="item"><a href="${link(typeKey(x))}">${esc(x.type === 'strength' ? x.note : `${TYPE_LABEL[x.type]} · ${x.km} km`)}</a>`;
      if (x.type !== 'race') h += `<button class="link" data-move="${esc(d)}|${i}">Verplaats</button>`;
      h += `</div>`;
    });
    h += `</div>`;
  });
  if (moving) {
    h += `<div class="sheetwrap"><div class="sheet"><h2>Verplaats naar</h2>${days.map((d) => pill(prettyDate(d), `data-moveto="${d}"`)).join('')}${pill('Annuleren', 'data-cancel-move', 'muted-pill')}</div></div>`;
  }
  return h;
}

function viewGoal(): string {
  const { avail, goal } = state;
  const z = hrZones(state.maxHr);
  let h = `<h1>Doel</h1><div class="card dark"><div class="light">${esc(goal.name)}</div><div class="huge">${goal.targetTimeMin ? fmtTime(goal.targetTimeMin) : '—'}</div>`;
  h += `<div class="light">Berekend potentieel: ${fmtTime(realisticMarathonMin(state.vdot, state.weeklyKm, state.longestRunKm))} (zuiver ${fmtTime(predictTimeMin(state.vdot, 42195))})</div>`;
  h += `<div class="row">${pill('−5 min', 'data-target="-5"', 'on-dark')}${pill('+5 min', 'data-target="5"', 'on-dark')}</div></div>`;
  h += `<h2>Loopdagen</h2><div class="muted">Tik de dagen aan waarop je kan lopen. Het schema kiest er maximaal ${avail.maxRunDays}.</div><div class="wrap">`;
  h += ORDER.map((d) => pill(weekdayShort(d), `data-day="${d}"`, avail.runDays.includes(d) ? 'active' : '')).join('') + `</div><div class="wrap">`;
  h += [3, 4, 5].map((n) => pill(`${n}× per week`, `data-maxrun="${n}"`, avail.maxRunDays === n ? 'active' : '')).join('') + `</div>`;
  h += `<h2>Krachttraining</h2><div class="wrap">${[2, 3].map((n) => pill(`${n}× per week`, `data-strength="${n}"`, avail.strengthPerWeek === n ? 'active' : '')).join('')}</div>`;
  h += `<h2>Vrij / vakantie</h2><div class="muted">Geen training in deze periodes (ook Kerst en Nieuwjaar).</div>`;
  avail.unavailable.forEach((r, i) => { h += `<div class="card small split"><span>${esc(r.from)} → ${esc(r.to)}</span><button class="link danger" data-delvac="${i}">Verwijder</button></div>`; });
  h += `<div class="row"><label class="field">Van<input type="date" id="vac-from"></label><label class="field">Tot<input type="date" id="vac-to"></label></div>${pill('Periode toevoegen', 'data-addvac', '')}`;
  h += `<h2>Conditie</h2><div class="card"><div>Conditiescore (VDOT): ${state.vdot.toFixed(1)}</div><div>Max. hartslag: ${state.maxHr} bpm</div><div>Rustig = zone 2: ${z.z2[0]}–${z.z2[1]} bpm</div><div>Weekvolume nu: ${state.weeklyKm} km · langste loop ${state.longestRunKm} km</div></div>`;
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
    out += `<div class="row wrap-row">${statTile('Afstand', `${x.km} km`)}${statTile('Tempo (indicatief)', paceText(x))}${statTile('Hartslag', hrText(x))}${statTile('Soort', TYPE_LABEL[x.type])}</div><p>${esc(x.note)}</p>`;
    if (x.type === 'easy' || x.type === 'long') out += `<p>Hartslag gaat voor tempo: voel je dat je boven het plafond komt, loop dan trager.</p>`;
  }
  if (x.exercises) out += `<div class="card">${x.exercises.map((e) => `<div>• ${esc(e)}</div>`).join('')}</div>`;
  const prev = state.feedback.find((f) => f.date === x.date && f.type === x.type);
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
  let body: string;
  if (h.startsWith('training-')) body = viewTraining(h);
  else if (h.startsWith('feedback-')) body = viewFeedback(h);
  else if (h === 'week') body = viewWeek();
  else if (h === 'doel') body = viewGoal();
  else body = viewToday();
  const tab = h === 'week' ? 'week' : h === 'doel' ? 'doel' : 'vandaag';
  const tabs = ['vandaag', 'week', 'doel'].map((t) => `<a href="${link(t)}" class="${tab === t ? 'on' : ''}">${t[0].toUpperCase() + t.slice(1)}</a>`).join('');
  document.getElementById('app')!.innerHTML = `<main>${body}</main><nav>${tabs}</nav>`;
  window.scrollTo(0, 0);
}

function setAvail(patch: Partial<Availability>) { state.avail = { ...state.avail, ...patch }; save(); render(); }

document.addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
  if (!t) return;
  const d = t.dataset;
  if (d.target) { state.goal = { ...state.goal, targetTimeMin: (state.goal.targetTimeMin ?? 225) + Number(d.target) }; save(); render(); }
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
    state.feedback = [...state.feedback.filter((f) => !(f.date === date && f.type === type)), { date, type, ...fb, note }];
    fb = { rpe: 5, fatigue: 3, pain: [] }; save(); location.hash = `training-${date}-${type}`;
  }
});
function keepNote() {
  const el = document.getElementById('fb-note') as HTMLTextAreaElement | null; const v = el?.value ?? '';
  render(); const n = document.getElementById('fb-note') as HTMLTextAreaElement | null; if (n) n.value = v;
}

window.addEventListener('hashchange', () => { moving = null; render(); });
render();
