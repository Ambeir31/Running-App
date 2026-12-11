import { mergeSource } from './agenda';
import { parseShortcutText, parseStamp } from './iphoneAgenda';

describe('parseStamp', () => {
  it('reads ISO 8601 with offset as local time', () => expect(parseStamp('2026-12-14T17:00:00+01:00')).toEqual({ date: '2026-12-14', time: '17:00' }));
  it('reads the Dutch default format', () => {
    expect(parseStamp('14 dec. 2026 om 17:00')).toEqual({ date: '2026-12-14', time: '17:00' });
    expect(parseStamp('maandag 14 december 2026 om 09:30')).toEqual({ date: '2026-12-14', time: '09:30' });
    expect(parseStamp('3 mrt 2027')).toEqual({ date: '2027-03-03', time: undefined });
  });
  it('reads numeric day-first dates', () => expect(parseStamp('14/12/2026 7:05')).toEqual({ date: '2026-12-14', time: '07:05' }));
  it('reads the English format with AM/PM', () => {
    expect(parseStamp('Dec 14, 2026 at 5:00 PM')).toEqual({ date: '2026-12-14', time: '17:00' });
    expect(parseStamp('Dec 14, 2026 at 12:15 AM')).toEqual({ date: '2026-12-14', time: '00:15' });
  });
  it('rejects nonsense', () => { expect(parseStamp('hallo')).toBeUndefined(); expect(parseStamp('2026-13-01')).toBeUndefined(); });
});

describe('parseShortcutText', () => {
  const text = [
    '2026-12-14T17:00:00+01:00 | 2026-12-14T21:30:00+01:00 | Vergadering',
    '15 dec. 2026 om 00:00 | 17 dec. 2026 om 23:59 | Citytrip | Parijs',
    'onzin zonder datum',
    '',
    '2026-12-14T17:00:00+01:00 | 2026-12-14T21:30:00+01:00 | Vergadering',
    '2027-06-01T10:00 | 2027-06-01T11:00 | Te laat',
  ].join('\n');
  const ev = parseShortcutText(text, '2026-12-11', '2027-03-21');
  it('keeps timed events with local times', () => expect(ev[0]).toMatchObject({ start: '2026-12-14T17:00', end: '2026-12-14T21:30', allDay: false, busy: true, title: 'Vergadering', src: 'iphone' }));
  it('turns 00:00–23:59 into an all-day event with an exclusive end, title with | kept', () => expect(ev[1]).toMatchObject({ start: '2026-12-15', end: '2026-12-18', allDay: true, title: 'Citytrip | Parijs' }));
  it('skips junk, duplicates and events outside the window', () => expect(ev).toHaveLength(2));
  it('accepts ; and tabs as separator', () => expect(parseShortcutText('2026-12-20T08:00;2026-12-20T09:00;Tandarts\n2026-12-21T08:00\t2026-12-21T09:00\tKapper', '2026-12-11', '2027-03-21').map((e) => e.title)).toEqual(['Tandarts', 'Kapper']));
  it('replaces only earlier iPhone events when merged', () => {
    const a = mergeSource(undefined, 'file', [{ id: 'f', start: '2026-12-20T08:00', end: '2026-12-20T09:00', allDay: false, busy: true, title: 'Uit bestand' }], '2026-12-11');
    const b = mergeSource(mergeSource(a, 'iphone', ev, '2026-12-11'), 'iphone', ev.slice(0, 1), '2026-12-12');
    expect(b.events.map((e) => e.title)).toEqual(['Vergadering', 'Uit bestand']);
    expect(b.linked?.iphone).toBe('2026-12-12');
  });
});
