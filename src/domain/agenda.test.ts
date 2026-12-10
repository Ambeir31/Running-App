import { Agenda, busyShare, dayCapacity, DEFAULT_WINDOW, durationMin, expandRrule, freeSlots, icsTime, parseIcs, toIcs, unzipIcs } from './agenda';

const FROM = '2026-12-01'; const TO = '2027-03-31';
const cal = (...events: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...events, 'END:VCALENDAR'].join('\r\n');
const ev = (...lines: string[]) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT'].join('\r\n');
const ag = (events: Agenda['events'], blockAllDay: Record<string, boolean> = {}) => ({ events, window: DEFAULT_WINDOW, blockAllDay });

describe('ICS times', () => {
  it('converts UTC, time zones and floating times to local time', () => {
    expect(icsTime('20261215T170000Z', {})).toEqual({ t: '2026-12-15T18:00', allDay: false }); // winter: UTC+1
    expect(icsTime('20260715T170000Z', {})).toEqual({ t: '2026-07-15T19:00', allDay: false }); // summer: UTC+2
    expect(icsTime('20261215T090000', { TZID: 'America/New_York' })?.t).toBe('2026-12-15T15:00');
    expect(icsTime('20261215T090000', { TZID: 'Romance Standard Time' })?.t).toBe('2026-12-15T09:00');
    expect(icsTime('20261215T090000', {})?.t).toBe('2026-12-15T09:00');
    expect(icsTime('20261215', { VALUE: 'DATE' })).toEqual({ t: '2026-12-15', allDay: true });
  });
  it('reads durations', () => {
    expect(durationMin('PT1H30M')).toBe(90);
    expect(durationMin('P1D')).toBe(1440);
  });
});

describe('parseIcs', () => {
  it('unfolds lines, skips cancelled events and reads free/busy', () => {
    const text = cal(
      ev('UID:a', 'DTSTART:20261215T080000Z', 'DTEND:20261215T090000Z', 'SUMMARY:Lange\r\n  vergadering', 'BEGIN:VALARM', 'TRIGGER:-PT15M', 'END:VALARM'),
      ev('UID:b', 'DTSTART:20261216T080000Z', 'DURATION:PT2H', 'SUMMARY:Geannuleerd', 'STATUS:CANCELLED'),
      ev('UID:c', 'DTSTART;VALUE=DATE:20261217', 'DTEND;VALUE=DATE:20261218', 'SUMMARY:Verjaardag Jan', 'TRANSP:TRANSPARENT'),
    );
    const e = parseIcs(text, FROM, TO);
    expect(e).toHaveLength(2);
    expect(e[0]).toMatchObject({ start: '2026-12-15T09:00', end: '2026-12-15T10:00', title: 'Lange vergadering', busy: true, allDay: false });
    expect(e[1]).toMatchObject({ start: '2026-12-17', end: '2026-12-18', allDay: true, busy: false });
  });

  it('expands weekly meetings with BYDAY, EXDATE and a moved occurrence', () => {
    const text = cal(
      ev('UID:w', 'DTSTART;TZID=Europe/Brussels:20261201T170000', 'DTEND;TZID=Europe/Brussels:20261201T213000', 'RRULE:FREQ=WEEKLY;BYDAY=TU,TH;UNTIL=20261231T235959Z', 'EXDATE;TZID=Europe/Brussels:20261208T170000', 'SUMMARY:Training club'),
      ev('UID:w', 'RECURRENCE-ID;TZID=Europe/Brussels:20261210T170000', 'DTSTART;TZID=Europe/Brussels:20261211T170000', 'DTEND;TZID=Europe/Brussels:20261211T190000', 'SUMMARY:Training club (verzet)'),
    );
    const starts = parseIcs(text, FROM, TO).map((x) => x.start);
    expect(starts).toContain('2026-12-01T17:00');
    expect(starts).toContain('2026-12-03T17:00');
    expect(starts).not.toContain('2026-12-08T17:00'); // EXDATE
    expect(starts).not.toContain('2026-12-10T17:00'); // replaced
    expect(starts).toContain('2026-12-11T17:00'); // the moved one
    expect(starts).toContain('2026-12-31T17:00');
    expect(starts.some((s) => s >= '2027')).toBe(false); // UNTIL
  });

  it('expands daily/monthly rules with INTERVAL and COUNT, also from long ago', () => {
    expect(expandRrule('2026-12-01T07:00', 'FREQ=DAILY;INTERVAL=2;COUNT=3', FROM, TO, new Set())).toEqual(['2026-12-01T07:00', '2026-12-03T07:00', '2026-12-05T07:00']);
    expect(expandRrule('2026-01-31T10:00', 'FREQ=MONTHLY', FROM, '2027-03-31', new Set())).toEqual(['2026-12-31T10:00', '2027-01-31T10:00', '2027-03-31T10:00']);
    expect(expandRrule('2015-01-05T07:00', 'FREQ=WEEKLY', '2026-12-01', '2026-12-14', new Set())).toEqual(['2026-12-07T07:00', '2026-12-14T07:00']);
  });
});

describe('free time', () => {
  const events = parseIcs(cal(
    ev('UID:1', 'DTSTART:20261215T080000', 'DTEND:20261215T170000', 'SUMMARY:Werk'),
    ev('UID:2', 'DTSTART:20261215T183000', 'DTEND:20261215T200000', 'SUMMARY:Etentje'),
    ev('UID:3', 'DTSTART;VALUE=DATE:20261218', 'DTEND;VALUE=DATE:20261221', 'SUMMARY:Citytrip'),
    ev('UID:4', 'DTSTART;VALUE=DATE:20261222', 'DTEND;VALUE=DATE:20261223', 'SUMMARY:Verjaardag', 'TRANSP:TRANSPARENT'),
    ev('UID:5', 'DTSTART:20261223T230000', 'DTEND:20261224T070000', 'SUMMARY:Nachtdienst'),
  ), FROM, TO);
  it('finds the free blocks within the training window', () => {
    expect(freeSlots('2026-12-15', ag(events))).toEqual([{ from: 360, to: 480 }, { from: 1020, to: 1110 }, { from: 1200, to: 1290 }]);
    expect(dayCapacity('2026-12-15', ag(events))).toBe(120);
  });
  it('blocks busy all-day events unless the person says otherwise, and not free ones', () => {
    expect(dayCapacity('2026-12-19', ag(events))).toBe(0);
    const id = events.find((e) => e.title === 'Citytrip')!.id;
    expect(dayCapacity('2026-12-19', ag(events, { [id]: false }))).toBe(930);
    expect(dayCapacity('2026-12-22', ag(events))).toBe(930);
    expect(busyShare('2026-12-19', ag(events))).toBe(1);
  });
  it('handles events across midnight', () => {
    expect(freeSlots('2026-12-24', ag(events))[0]).toEqual({ from: 420, to: 1290 });
  });
});

describe('export and zip', () => {
  it('writes a valid ics that reads back', () => {
    const ics = toIcs([{ date: '2026-12-15', from: 1080, to: 1140, title: 'Rustige duurloop 8 km', note: 'Praattempo; hartslag < 149', uid: 'x1' }], '20261210T000000Z');
    const back = parseIcs(ics, FROM, TO);
    expect(back[0]).toMatchObject({ start: '2026-12-15T18:00', end: '2026-12-15T19:00', title: 'Rustige duurloop 8 km' });
  });

  it('reads .ics files from a Google export zip', async () => {
    const enc = new TextEncoder();
    const content = cal(ev('UID:z', 'DTSTART:20261215T080000', 'DTEND:20261215T090000', 'SUMMARY:Uit zip'));
    const comp = new Uint8Array(await new Response(new Blob([enc.encode(content)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    const name = enc.encode('agenda@gmail.com.ics');
    const local = new Uint8Array(30 + name.length); const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(8, 8, true); lv.setUint32(18, comp.length, true); lv.setUint16(26, name.length, true); local.set(name, 30);
    const central = new Uint8Array(46 + name.length); const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(10, 8, true); cv.setUint32(20, comp.length, true); cv.setUint16(28, name.length, true); cv.setUint32(42, 0, true); central.set(name, 46);
    const cdOff = local.length + comp.length;
    const end = new Uint8Array(22); const ev2 = new DataView(end.buffer);
    ev2.setUint32(0, 0x06054b50, true); ev2.setUint16(10, 1, true); ev2.setUint32(12, central.length, true); ev2.setUint32(16, cdOff, true);
    const zip = new Uint8Array([...local, ...comp, ...central, ...end]);
    const files = await unzipIcs(zip.buffer);
    expect(files).toHaveLength(1);
    expect(parseIcs(files[0], FROM, TO)[0].title).toBe('Uit zip');
  });
});
