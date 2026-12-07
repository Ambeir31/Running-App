const DAYS = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
const SHORT = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
const MONTHS = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

export const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const todayIso = () => toIso(new Date());
const parse = (s: string) => new Date(s + 'T00:00:00Z');
export const weekdayName = (s: string) => DAYS[parse(s).getUTCDay()];
export const weekdayShort = (i: number) => SHORT[i];
export const prettyDate = (s: string) => { const d = parse(s); return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
export const daysUntil = (s: string, from = todayIso()) => Math.round((parse(s).getTime() - parse(from).getTime()) / 86400000);
export const fmtPace = (m: number) => `${Math.floor(m)}:${String(Math.round((m % 1) * 60)).padStart(2, '0')}`;
