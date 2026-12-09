import { Activity, assess, dedupe, expectedNow, levelDrift, vdotFromHr } from './activities';
import { vdotFromRace } from './fitness';
import { parseActivityFile, parseDate, parseDuration, parseFit, parseGarminCsv, parseGpx, parseNum } from './garminImport';

const TODAY = '2026-12-09';
const back = (n: number) => { const d = new Date(TODAY + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const run = (daysAgo: number, km: number, minutes: number, avgHr?: number, maxHr?: number): Activity => ({ date: back(daysAgo), km, minutes, avgHr, maxHr, source: 'csv' });

describe('Garmin CSV', () => {
  it('reads the English export and keeps only runs', () => {
    const csv = [
      'Activity Type,Date,Favorite,Title,Distance,Calories,Time,Avg HR,Max HR,Avg Pace',
      'Running,2026-12-02 10:15:00,false,"Diest, wedstrijd",8.36,"612",00:35:30,189,198,4:15',
      'Walking,2026-12-03 12:00:00,false,Wandeling,4.10,200,00:50:00,95,110,12:11',
      'Trail Running,2026-11-29 09:00:00,false,Trail,14.20,"1,100",01:32:10,150,171,6:29',
      'Treadmill Running,2026-11-27 18:00:00,false,Loopband,6.00,400,35:00,145,160,5:50',
    ].join('\n');
    const r = parseGarminCsv(csv);
    expect(r.activities).toHaveLength(3);
    expect(r.skipped).toBe(1);
    expect(r.activities[0]).toMatchObject({ date: '2026-12-02', km: 8.36, avgHr: 189, maxHr: 198 });
    expect(r.activities[0].minutes).toBeCloseTo(35.5, 1);
    expect(r.activities[1].trail).toBe(true);
    expect(r.activities[2].minutes).toBe(35);
  });

  it('reads a Dutch export with semicolons and decimal commas', () => {
    const csv = [
      'Activiteittype;Datum;Titel;Afstand;Tijd;Gem. HS;Max. HS',
      'Hardlopen;2026-12-06 08:00:00;Duurloop;"17,02";01:38:20;148;162',
      'Fietsen;2026-12-05 08:00:00;Rit;"40,00";01:20:00;130;150',
    ].join('\n');
    const r = parseGarminCsv(csv);
    expect(r.activities).toHaveLength(1);
    expect(r.activities[0]).toMatchObject({ date: '2026-12-06', km: 17.02, avgHr: 148, maxHr: 162 });
  });

  it('refuses a file that is not an activity export', () => {
    expect(parseGarminCsv('naam,adres\nJan,Straat').error).toMatch(/kolommen/);
  });

  it('parses numbers, durations and dates in the usual formats', () => {
    expect(parseNum('10,02')).toBe(10.02);
    expect(parseNum('1,234')).toBe(1234);
    expect(parseNum('1.234,5')).toBe(1234.5);
    expect(parseNum('--')).toBeUndefined();
    expect(parseDuration('1:02:30')).toBeCloseTo(62.5);
    expect(parseDuration('45:12')).toBeCloseTo(45.2);
    expect(parseDate('2026-12-02 10:15:00')).toBe('2026-12-02');
    expect(parseDate('12/25/2026')).toBe('2026-12-25');
    expect(parseDate('02-12-2026')).toBe('2026-12-02');
    expect(parseDate('Dec 2, 2026')).toBe('2026-12-02');
    expect(parseDate('2 dec. 2026')).toBe('2026-12-02');
  });
});

describe('GPX', () => {
  it('measures distance, time and heart rate', () => {
    const pts = Array.from({ length: 11 }, (_, i) => `<trkpt lat="${51 + i * 0.0009}" lon="3.7"><time>2026-12-01T10:${String(i).padStart(2, '0')}:00Z</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${140 + i}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>`).join('');
    const r = parseGpx(`<?xml version="1.0"?><gpx><trk><type>running</type><trkseg>${pts}</trkseg></trk></gpx>`);
    expect(r.activities).toHaveLength(1);
    const a = r.activities[0];
    expect(a.date).toBe('2026-12-01');
    expect(a.km).toBeCloseTo(1.0, 1);
    expect(a.minutes).toBe(10);
    expect(a.avgHr).toBe(145);
    expect(a.maxHr).toBe(150);
  });
  it('skips a walk', () => {
    expect(parseGpx('<gpx><trk><type>walking</type></trk></gpx>').activities).toHaveLength(0);
  });
});

/** Build a tiny FIT file with one session message. */
function fitFile(sport: number, startFit: number, timerMs: number, distCm: number, avg: number, max: number): ArrayBuffer {
  const def = [0x40, 0, 0, 18, 0, 6, 2, 4, 0x86, 5, 1, 0x00, 8, 4, 0x86, 9, 4, 0x86, 16, 1, 0x02, 17, 1, 0x02];
  const data = new Uint8Array(1 + 4 + 1 + 4 + 4 + 1 + 1);
  const dv = new DataView(data.buffer);
  data[0] = 0x00; dv.setUint32(1, startFit, true); data[5] = sport; dv.setUint32(6, timerMs, true); dv.setUint32(10, distCm, true); data[14] = avg; data[15] = max;
  const body = new Uint8Array([...def, ...data]);
  const buf = new Uint8Array(14 + body.length + 2);
  const h = new DataView(buf.buffer);
  buf[0] = 14; buf[1] = 0x20; h.setUint16(2, 2132, true); h.setUint32(4, body.length, true);
  buf.set([0x2e, 0x46, 0x49, 0x54], 8); buf.set(body, 14);
  return buf.buffer;
}

describe('FIT', () => {
  const start = Date.parse('2026-12-02T10:00:00Z') / 1000 - 631065600;
  it('reads the session of a run', () => {
    const r = parseFit(fitFile(1, start, 2130000, 836000, 189, 198));
    expect(r.activities).toEqual([{ date: '2026-12-02', km: 8.36, minutes: 35.5, avgHr: 189, maxHr: 198, trail: false, source: 'fit' }]);
  });
  it('ignores a bike ride and non-FIT files', () => {
    expect(parseFit(fitFile(2, start, 3600000, 3000000, 130, 150)).activities).toHaveLength(0);
    expect(parseFit(new Uint8Array(20).buffer).error).toBeTruthy();
  });
  it('is picked by file name', () => {
    expect(parseActivityFile('run.fit', fitFile(1, start, 2130000, 836000, 189, 198)).activities).toHaveLength(1);
  });
});

describe('level from data', () => {
  it('estimates VDOT from heart rate close to the race result', () => {
    // A 5:30/km easy run at 74 % of max HR for someone with VDOT ≈ 48.
    const v = vdotFromHr(10, 55, 147, 198)!;
    expect(v).toBeGreaterThan(42);
    expect(v).toBeLessThan(55);
    expect(vdotFromHr(10, 55, 120, 198)).toBeUndefined(); // too easy to say anything
  });

  it('summarises the last weeks', () => {
    const acts = [
      run(1, 8, 45, 146, 160), run(3, 10, 56, 148, 162), run(5, 6, 33, 145, 158), run(7, 17, 98, 148, 165),
      run(9, 8, 45, 147, 161), run(12, 10, 56, 149, 163), run(14, 15, 86, 147, 166), run(18, 8, 44, 146, 160),
      run(21, 12, 67, 147, 162), run(25, 8.36, 35.5, 189, 198), run(200, 5, 30, 150, 170),
    ];
    const a = assess(acts, TODAY, 198)!;
    expect(a.weeklyKm).toBeCloseTo((8 + 10 + 6 + 17 + 8 + 10 + 15 + 8 + 12 + 8.36) / 4, 1);
    expect(a.longestKm).toBe(17);
    expect(a.vdotBasis).toBe('race');
    expect(a.vdot).toBeCloseTo(vdotFromRace(8360, 35.5), 1);
    // Without the race the easy runs give a heart-rate estimate in the same range.
    const easy = assess(acts.filter((x) => x.avgHr !== 189), TODAY, 198)!;
    expect(easy.vdotBasis).toBe('hr');
    expect(easy.vdot).toBeGreaterThan(43);
    expect(easy.vdot).toBeLessThan(53);
    expect(a.maxHrSeen).toBe(198);
    expect(a.level).toBe('recreational');
    expect(a.continuousMin).toBe(45);
    expect(a.historyWeeks).toBe(28);
  });

  it('uses the best effort without heart rate, and calls a long break beginner', () => {
    const a = assess([run(40, 5, 25), run(45, 5, 30)], TODAY)!;
    expect(a.vdotBasis).toBe('best');
    expect(a.vdot).toBeCloseTo(vdotFromRace(5000, 25), 1);
    expect(a.level).toBe('beginner');
    expect(a.weeklyKm).toBe(0);
  });

  it('counts the same run once and prefers the copy with heart rate', () => {
    const d = dedupe([run(1, 10, 55), { ...run(1, 10.1, 55, 150), source: 'fit' }]);
    expect(d).toHaveLength(1);
    expect(d[0].avgHr).toBe(150);
  });

  it('reports drift from the plan', () => {
    const a = assess([run(1, 10, 55, 147), run(3, 10, 55, 147), run(8, 12, 66, 147), run(15, 18, 100, 147), run(20, 10, 55, 147)], TODAY, 198)!;
    expect(levelDrift(a, { weeklyKm: 20, longestRunKm: 8, vdot: a.vdot! })).toHaveLength(2);
    expect(levelDrift(a, { weeklyKm: a.weeklyKm, longestRunKm: a.longestKm, vdot: a.vdot! })).toHaveLength(0);
  });
});

describe('expected volume now', () => {
  it('uses the planned km once the plan runs, the starting volume before', () => {
    const sess = [{ date: back(6), km: 10, type: 'easy' }, { date: back(3), km: 16, type: 'long' }, { date: back(2), km: 0, type: 'strength' }];
    const e = expectedNow(sess, back(7), { weeklyKm: 20, longestRunKm: 12 }, TODAY);
    expect(e.weeklyKm).toBeCloseTo((26 + 20 * 3) / 4, 1);
    expect(e.longestRunKm).toBe(16);
  });
});
