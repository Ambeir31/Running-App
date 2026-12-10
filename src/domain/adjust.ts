import { Session, SessionType, Week } from './types';

/**
 * Changes a coach (or an AI coach) proposes for the plan, in a fixed format the app can apply by
 * itself. The keys are Dutch because the person may see the raw block; the app reads it either
 * from a structured API answer or from text pasted back from a chat.
 */
export interface CoachAdjust {
  instellingen: {
    loopdagen: number | null; kracht: number | null; streeftijd: string | null;
    maxHartslag: number | null; weekKm: number | null; langsteLoop: number | null;
  };
  volume: { van: string; tot: string; factor: number }[];
  langeLoopMax: number | null;
  trainingen: TrainingEdit[];
}
export interface TrainingEdit {
  datum: string; type: string | null; actie: 'wijzig' | 'schrap' | 'verplaats' | 'nieuw';
  km: number | null; minuten: number | null; nieuwType: string | null; naar: string | null; notitie: string | null;
}
export interface CoachAnswer { oordeel: string; punten: string[]; aanpassingen: CoachAdjust }

/** What stays stored on the profile: the edits that change sessions after the planner ran. */
export interface PlanEdits {
  volume: { van: string; tot: string; factor: number }[];
  langeLoopMax?: number;
  trainingen: TrainingEdit[];
}

export const RUN_TYPES: SessionType[] = ['easy', 'long', 'tempo', 'interval', 'runwalk', 'strength', 'rest'];
const EDIT_TYPES = new Set<string>(RUN_TYPES);
const ACTIONS = new Set(['wijzig', 'schrap', 'verplaats', 'nieuw']);
const isDate = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
const numOr = (v: unknown, lo: number, hi: number): number | null => {
  const n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null;
};
const typeOr = (v: unknown): string | null => (typeof v === 'string' && EDIT_TYPES.has(v) ? v : null);

/** JSON schema for structured output (all keys required, null where not used). */
export const ADJUST_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['oordeel', 'punten', 'aanpassingen'],
  properties: {
    oordeel: { type: 'string' },
    punten: { type: 'array', items: { type: 'string' } },
    aanpassingen: {
      type: 'object', additionalProperties: false, required: ['instellingen', 'volume', 'langeLoopMax', 'trainingen'],
      properties: {
        instellingen: {
          type: 'object', additionalProperties: false,
          required: ['loopdagen', 'kracht', 'streeftijd', 'maxHartslag', 'weekKm', 'langsteLoop'],
          properties: {
            loopdagen: { type: ['integer', 'null'] }, kracht: { type: ['integer', 'null'] }, streeftijd: { type: ['string', 'null'] },
            maxHartslag: { type: ['integer', 'null'] }, weekKm: { type: ['number', 'null'] }, langsteLoop: { type: ['number', 'null'] },
          },
        },
        volume: {
          type: 'array', items: {
            type: 'object', additionalProperties: false, required: ['van', 'tot', 'factor'],
            properties: { van: { type: 'string' }, tot: { type: 'string' }, factor: { type: 'number' } },
          },
        },
        langeLoopMax: { type: ['number', 'null'] },
        trainingen: {
          type: 'array', items: {
            type: 'object', additionalProperties: false, required: ['datum', 'type', 'actie', 'km', 'minuten', 'nieuwType', 'naar', 'notitie'],
            properties: {
              datum: { type: 'string' }, type: { type: ['string', 'null'] },
              actie: { type: 'string', enum: ['wijzig', 'schrap', 'verplaats', 'nieuw'] },
              km: { type: ['number', 'null'] }, minuten: { type: ['number', 'null'] }, nieuwType: { type: ['string', 'null'] },
              naar: { type: ['string', 'null'] }, notitie: { type: ['string', 'null'] },
            },
          },
        },
      },
    },
  },
} as const;

export const ADJUST_START = 'AANPASSINGEN-START';
export const ADJUST_END = 'AANPASSINGEN-EINDE';

/** Clean an untrusted object into a CoachAdjust: unknown keys dropped, numbers clamped, bad entries skipped. */
export function cleanAdjust(raw: unknown): { adjust: CoachAdjust; dropped: number } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const ins = (r.instellingen && typeof r.instellingen === 'object' ? r.instellingen : {}) as Record<string, unknown>;
  let dropped = 0;
  const loop = numOr(ins.loopdagen, 2, 6), kracht = numOr(ins.kracht, 0, 3);
  const adjust: CoachAdjust = {
    instellingen: {
      loopdagen: loop === null ? null : Math.round(loop), kracht: kracht === null ? null : Math.round(kracht),
      streeftijd: typeof ins.streeftijd === 'string' && ins.streeftijd.trim() ? ins.streeftijd.trim() : null,
      maxHartslag: numOr(ins.maxHartslag, 140, 220), weekKm: numOr(ins.weekKm, 0, 200), langsteLoop: numOr(ins.langsteLoop, 0, 60),
    },
    volume: [], langeLoopMax: numOr(r.langeLoopMax, 3, 42), trainingen: [],
  };
  for (const v of Array.isArray(r.volume) ? r.volume : []) {
    const x = v as Record<string, unknown>;
    const f = numOr(x?.factor, 0.5, 1.3);
    if (isDate(x?.van) && isDate(x?.tot) && x.van <= x.tot && f !== null && f !== 1) adjust.volume.push({ van: x.van, tot: x.tot, factor: Math.round(f * 100) / 100 });
    else dropped++;
  }
  for (const t of Array.isArray(r.trainingen) ? r.trainingen : []) {
    const x = (t ?? {}) as Record<string, unknown>;
    const actie = typeof x.actie === 'string' && ACTIONS.has(x.actie) ? (x.actie as TrainingEdit['actie']) : null;
    const edit: TrainingEdit = {
      datum: isDate(x.datum) ? x.datum : '', type: typeOr(x.type), actie: actie ?? 'wijzig',
      km: numOr(x.km, 0.5, 45), minuten: numOr(x.minuten, 5, 300), nieuwType: typeOr(x.nieuwType),
      naar: isDate(x.naar) ? x.naar : null, notitie: typeof x.notitie === 'string' && x.notitie.trim() ? x.notitie.trim().slice(0, 300) : null,
    };
    const ok = actie && edit.datum && (actie !== 'verplaats' || edit.naar) && (actie !== 'wijzig' || edit.km !== null || edit.minuten !== null || edit.nieuwType || edit.notitie);
    if (ok) adjust.trainingen.push(edit); else dropped++;
  }
  return { adjust, dropped };
}

/** Find the block in a pasted answer: between the markers, in a ```json fence, or the outermost {…}. */
export function parseCoachText(text: string): { answer?: CoachAnswer; dropped: number; error?: string } {
  const t = text.trim();
  const m = t.indexOf(ADJUST_START), e = t.indexOf(ADJUST_END);
  const fenced = t.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidates = [
    m >= 0 && e > m ? t.slice(m + ADJUST_START.length, e) : '',
    fenced?.[1] ?? '',
    t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1),
  ].filter((c) => c.trim().startsWith('{'));
  for (const c of candidates) {
    try {
      const j = JSON.parse(c.trim()) as Record<string, unknown>;
      const inner = j.aanpassingen ?? (j.instellingen || j.trainingen || j.volume ? j : undefined);
      if (!inner) continue;
      const { adjust, dropped } = cleanAdjust(inner);
      return {
        answer: {
          oordeel: typeof j.oordeel === 'string' ? j.oordeel : '',
          punten: Array.isArray(j.punten) ? j.punten.filter((p): p is string => typeof p === 'string').slice(0, 12) : [],
          aanpassingen: adjust,
        },
        dropped,
      };
    } catch { /* try the next candidate */ }
  }
  return { dropped: 0, error: 'Geen aanpassingscode gevonden. Kopieer het volledige antwoord van de AI (met het blok tussen AANPASSINGEN-START en AANPASSINGEN-EINDE).' };
}

export const isEmptyAdjust = (a: CoachAdjust) =>
  Object.values(a.instellingen).every((v) => v === null) && !a.volume.length && a.langeLoopMax === null && !a.trainingen.length;

const round1 = (n: number) => Math.round(n * 10) / 10;
const isRun = (s: Session) => s.type !== 'strength' && s.type !== 'rest' && s.type !== 'race';

/** Match an edit to a session of that day: same type, or else the day's first run. */
function matches(s: Session, e: TrainingEdit): boolean {
  if (s.date !== e.datum) return false;
  return e.type ? s.type === e.type : isRun(s);
}

/** Apply stored edits to a freshly built plan. Returns the plan and which edits found no session. */
export function applyEdits(weeks: Week[], edits: PlanEdits | undefined): { weeks: Week[]; unmatched: TrainingEdit[] } {
  if (!edits) return { weeks, unmatched: [] };
  const unmatched: TrainingEdit[] = [];
  const out = weeks.map((w) => ({ ...w, sessions: w.sessions.map((s) => ({ ...s })) }));
  const all = () => out.flatMap((w) => w.sessions);
  for (const v of edits.volume) {
    all().forEach((s) => {
      if (!isRun(s) || s.date < v.van || s.date > v.tot) return;
      s.km = round1(s.km * v.factor);
      if (s.minutes) s.minutes = Math.round(s.minutes * v.factor);
    });
  }
  if (edits.langeLoopMax) all().forEach((s) => { if (s.type === 'long' && s.km > edits.langeLoopMax!) s.km = edits.langeLoopMax!; });
  for (const e of edits.trainingen) {
    if (e.actie === 'verplaats') continue; // stored as a move
    const w = out.find((x) => x.start <= e.datum && e.datum < addDays(x.start, 7));
    if (!w) { unmatched.push(e); continue; }
    if (e.actie === 'nieuw') {
      const type = (e.nieuwType ?? e.type ?? 'easy') as SessionType;
      w.sessions.push({ date: e.datum, type, km: e.km ?? (e.minuten ? round1(e.minuten / 6) : 5), minutes: e.minuten ?? undefined, note: e.notitie ?? 'Toegevoegd door de coachcontrole.' });
      w.sessions.sort((a, b) => a.date.localeCompare(b.date));
      continue;
    }
    const i = w.sessions.findIndex((s) => matches(s, e));
    if (i < 0) { unmatched.push(e); continue; }
    if (e.actie === 'schrap') { w.sessions.splice(i, 1); continue; }
    const s = w.sessions[i];
    if (e.nieuwType && e.nieuwType !== s.type) {
      s.type = e.nieuwType as SessionType;
      if (s.type === 'tempo' || s.type === 'interval') s.hrCeiling = undefined;
    }
    if (e.km !== null) s.km = round1(e.km);
    if (e.minuten !== null) s.minutes = Math.round(e.minuten);
    if (e.notitie) s.note = `${s.note ? s.note + ' ' : ''}Coach: ${e.notitie}`;
  }
  // Week totals follow the sessions that changed.
  out.forEach((w, k) => {
    const before = weeks[k].sessions.filter(isRun).reduce((t, s) => t + s.km, 0);
    const after = w.sessions.filter(isRun).reduce((t, s) => t + s.km, 0);
    if (Math.abs(after - before) > 0.05) w.targetKm = Math.round(after);
  });
  return { weeks: out, unmatched };
}

/** Merge a new set of edits into what was stored before (later edits of the same session win). */
export function mergeEdits(old: PlanEdits | undefined, a: CoachAdjust): PlanEdits {
  const keep = (old?.trainingen ?? []).filter((o) => !a.trainingen.some((n) => n.datum === o.datum && n.type === o.type && n.actie === o.actie));
  return {
    volume: [...(old?.volume ?? []), ...a.volume],
    langeLoopMax: a.langeLoopMax ?? old?.langeLoopMax,
    trainingen: [...keep, ...a.trainingen.filter((t) => t.actie !== 'verplaats')],
  };
}

function addDays(d: string, n: number) {
  const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
