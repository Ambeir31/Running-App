jest.mock('expo-document-picker', () => ({}));
import { fetchAgendaUrl, isIcloud, linkLabel, readAgendaLinks } from './pickAgenda';

const cal = (title: string, day = '20261215') => `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:${title}\r\nDTSTART:${day}T170000\r\nDTEND:${day}T210000\r\nSUMMARY:${title}\r\nEND:VEVENT\r\nEND:VCALENDAR`;
const res = (body: string, status = 200) => new Response(body, { status });
const B = 'https://running-coach-strava.x.workers.dev';

describe('agenda links', () => {
  it('reads an iCloud link through the bridge (webcal becomes https)', async () => {
    const f = jest.fn().mockResolvedValue(res(cal('Werk')));
    const r = await fetchAgendaUrl('webcal://p34-caldav.icloud.com/published/2/ABC', '2026-12-11', '2027-03-21', B, f as never);
    expect(f.mock.calls[0][0]).toBe(`${B}/ics?url=${encodeURIComponent('https://p34-caldav.icloud.com/published/2/ABC')}`);
    expect(r.events.map((e) => e.title)).toEqual(['Werk']);
  });
  it('without a bridge the browser tries itself', async () => {
    const f = jest.fn().mockResolvedValue(res(cal('Thuis')));
    await fetchAgendaUrl('https://calendar.google.com/calendar/ical/a/basic.ics', '2026-12-11', '2027-03-21', '', f as never);
    expect(f.mock.calls[0][0]).toBe('https://calendar.google.com/calendar/ical/a/basic.ics');
  });
  it('explains a calendar that is no longer shared', async () => {
    const r = await fetchAgendaUrl('webcal://p1-caldav.icloud.com/published/2/X', '2026-12-11', '2027-03-21', B, jest.fn().mockResolvedValue(res('{}', 404)) as never);
    expect(r.error).toMatch(/Openbare agenda/);
  });
  it('combines several links and reports which one failed', async () => {
    const f = jest.fn((u: string) => Promise.resolve(u.includes('THUIS') ? res(cal('Thuis', '20261216')) : u.includes('WERK') ? res(cal('Werk')) : res('', 502)));
    const ok = await readAgendaLinks(['webcal://p1-caldav.icloud.com/published/2/THUIS', 'webcal://p2-caldav.icloud.com/published/2/WERK'], '2026-12-11', '2027-03-21', B, f as never);
    expect(ok.errors).toEqual([]);
    expect(ok.events.map((e) => e.title).sort()).toEqual(['Thuis', 'Werk']);
    const bad = await readAgendaLinks(['webcal://p1-caldav.icloud.com/published/2/THUIS', 'webcal://p2-caldav.icloud.com/published/2/KAPOT'], '2026-12-11', '2027-03-21', B, f as never);
    expect(bad.errors).toHaveLength(1);
    expect(bad.errors[0]).toMatch(/^iCloud-agenda/);
  });
  it('labels links', () => {
    expect(linkLabel('webcal://p1-caldav.icloud.com/x')).toBe('iCloud-agenda (iPhone)');
    expect(linkLabel('https://calendar.google.com/x')).toBe('Google Agenda');
    expect(isIcloud('https://p1-caldav.icloud.com/x')).toBe(true);
    expect(isIcloud('https://calendar.google.com/x')).toBe(false);
  });
});
