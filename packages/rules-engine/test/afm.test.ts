import { Ajv2020 } from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import { STANDARD_SOLO, buildAfmScheme, evaluate, forecast, schemeJsonSchema, validateScheme } from '../src/index.js';
import type { AfmHours, Breach, SchemeDefinition, WorkRestEvent } from '../src/index.js';
import { CERT } from './afmFixture.js';
import { at, ctx, schedule } from './helpers.js';

function afm(h: AfmHours = CERT): SchemeDefinition {
  const r = buildAfmScheme(h);
  if (!r.ok) throw new Error(r.errors.join('; '));
  return r.scheme;
}

const normal = (bs: Breach[], req?: string): Breach[] => bs.filter((b) => b.kind === 'normal_limit' && (req === undefined || b.requirementId === req));

/** Long day: 14 h 30 work 06:00-21:00 with two 15 min breaks, then rest to 06:00. Over the 14 h normal limit. */
const LONG: Parameters<typeof schedule>[1] = [['w', '11:00'], ['r', '11:15'], ['w', '16:15'], ['r', '16:30'], ['w', '21:00'], ['r', '06:00']];
/** Short day: 9 h 45 work 06:00-16:00, then rest to 06:00. */
const SHORT: Parameters<typeof schedule>[1] = [['w', '11:00'], ['r', '11:15'], ['w', '16:00'], ['r', '06:00']];

/** Consecutive days from day 0 06:00 (after a rest from 22:00 the evening before), L = long, S = short. */
function days(pattern: string): WorkRestEvent[] {
  const steps = [...pattern].flatMap((c) => (c === 'L' ? LONG : SHORT));
  return [...schedule('22:00', [['r', '06:00']], { day: -1 }), ...schedule('06:00', steps)];
}

describe('AFM: scheme built from the certificate Table 1', () => {
  it('rows become rules with the certificate values (minutes)', () => {
    const s = afm();
    expect(s.family).toBe('afm');
    expect(s.switchingOut).toBe('reset_only');
    expect(s.resetRestMinutes).toBe(2880);
    const r = Object.fromEntries(s.rules.map((x) => [x.period, x]));
    expect(r[315]?.maxWork?.minutes).toBe(300);
    expect(r[315]?.countFrom).toBe('any_rest');
    expect(r[315]?.minRest?.map((q) => [q.id, q.total])).toEqual([['rest-total', 15]]);

    expect(r[1440]?.maxWork).toEqual({ minutes: 930, measure: 'work', normalLimit: { minutes: 840, maxTimes: 3, inPeriod: 10080, notOnConsecutiveDays: true } });
    expect(r[1440]?.countFrom).toBe('relevant_major_rest');
    expect(r[1440]?.majorRest).toEqual([{ minContinuous: 420, stationary: true }]);
    expect(r[1440]?.minRest?.map((q) => [q.id, q.total, q.continuous, q.stationary])).toEqual([
      ['rest-total', 510, false, false],
      ['rest-continuous-stationary', 420, true, true],
    ]);

    expect(r[20160]?.maxWork?.minutes).toBe(10080);
    expect(r[20160]?.majorRest).toEqual([{ minContinuous: 1440, stationary: true }]);
    expect(r[20160]?.minRest?.map((q) => [q.id, q.total, q.count ?? 1])).toEqual([
      ['rest-total', 10080, 1],
      ['rest-continuous-stationary', 1440, 2],
      ['night-rest', 420, 4],
    ]);
    expect(r[40320]?.maxWork?.minutes).toBe(17280);
    expect(r[40320]?.minRest?.map((q) => [q.id, q.total, q.count ?? 1])).toEqual([
      ['rest-total', 23040, 1],
      ['rest-continuous-stationary', 1440, 4],
      ['night-rest', 420, 8],
    ]);
  });

  it('the built scheme passes the engine validator and the published JSON Schema', () => {
    const s = afm();
    expect(validateScheme(JSON.parse(JSON.stringify(s))).ok).toBe(true);
    const ajv = new Ajv2020({ strict: false });
    expect(ajv.validate(schemeJsonSchema, s)).toBe(true);
  });

  it('rejects rows that do not add up or are entered twice', () => {
    const bad = buildAfmScheme({ ...CERT, rows: [{ period: 1440, maxWork: 960, minRest: 510 }, { period: 1440, maxWork: 600 }] });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.errors.some((e) => e.includes('more than 24 h'))).toBe(true);
      expect(bad.errors.some((e) => e.includes('more than once'))).toBe(true);
    }
    expect(buildAfmScheme({ ...CERT, rows: [] }).ok).toBe(false);
    expect(buildAfmScheme({ ...CERT, rows: [{ period: 315, maxWork: 300, relevantMajorRest: 420 }] }).ok).toBe(false);
    expect(buildAfmScheme({ ...CERT, rows: [{ period: 1440, maxWork: 930, normalLimit: { minutes: 930, maxTimes: 3, inPeriod: 10080, notOnConsecutiveDays: true } }] }).ok).toBe(false);
  });

  it('the validator rejects a normal limit that is not below the maximum, or on long/night work', () => {
    const s = afm();
    const day = s.rules.find((r) => r.period === 1440);
    if (!day?.maxWork?.normalLimit) throw new Error('fixture');
    const above = { ...s, rules: s.rules.map((r) => (r === day ? { ...r, maxWork: { ...day.maxWork, normalLimit: { ...day.maxWork?.normalLimit, minutes: 930 } } } : r)) };
    expect(validateScheme(above).ok).toBe(false);
  });
});

describe('AFM: evaluation with the certificate hours', () => {
  it('a 15 h 30 work day is within the 24 h maximum; 15 h 45 is a breach', () => {
    const ok = schedule('22:00', [['r', '06:00'], ['w', '11:00'], ['r', '11:15'], ['w', '16:15'], ['r', '16:30'], ['w', '21:30'], ['r', '22:00'], ['w', '22:30'], ['r', '08:00']], { day: -1 });
    const r = evaluate(ok, ctx(afm()));
    expect(r.breaches.filter((b) => b.kind === 'max_work')).toEqual([]);
    const over = schedule('22:00', [['r', '06:00'], ['w', '11:00'], ['r', '11:15'], ['w', '16:15'], ['r', '16:30'], ['w', '21:30'], ['r', '22:00'], ['w', '22:45'], ['r', '08:00']], { day: -1 });
    const b = evaluate(over, ctx(afm())).breaches.filter((x) => x.kind === 'max_work' && x.ruleId === 'afm-1440m');
    expect(b.length).toBeGreaterThan(0);
    expect(b[0]?.actual).toBe(945);
  });

  it('the 24 h rest needs 8 h 30 in total including 7 continuous hours stationary', () => {
    // Two 15 min breaks and 7 h 45 continuous rest (22:00-05:45): 8 h 15 rest in the 24 h from 06:00.
    const ev = schedule('22:00', [['r', '06:00'], ['w', '11:00'], ['r', '11:15'], ['w', '16:15'], ['r', '16:30'], ['w', '22:00'], ['r', '05:45'], ['w', '07:00'], ['r', '20:00']], { day: -1 });
    const b = evaluate(ev, ctx(afm())).breaches.filter((x) => x.ruleId === 'afm-1440m' && x.kind === 'min_rest');
    expect(b.map((x) => x.requirementId)).toContain('rest-total');
    expect(b.map((x) => x.requirementId)).not.toContain('rest-continuous-stationary');
  });

  it('three long days in 7 days, not consecutive: no normal-limit breach', () => {
    const r = evaluate(days('LSLSLS'), ctx(afm()));
    expect(normal(r.breaches)).toEqual([]);
    expect(r.breaches.filter((b) => b.ruleId === 'afm-1440m')).toEqual([]);
  });

  it('a fourth day over the 14 h normal limit within 7 days is a breach @unverified', () => {
    const r = evaluate(days('LSLSLSL'), ctx(afm()));
    const b = normal(r.breaches, 'normal-limit-times');
    expect(b).toHaveLength(1);
    expect(b[0]?.windowStart).toBe(at(6, '06:00'));
    expect(b[0]?.actual).toBe(4);
    expect(b[0]?.limit).toBe(3);
    expect(normal(r.breaches, 'normal-limit-consecutive')).toEqual([]);
  });

  it('a long day more than 7 days after the first is the third in the window again', () => {
    const r = evaluate(days('LSLSSSSL'), ctx(afm()));
    expect(normal(r.breaches)).toEqual([]);
  });

  it('two long days on consecutive days are a breach @unverified', () => {
    const r = evaluate(days('SLLS'), ctx(afm()));
    const b = normal(r.breaches, 'normal-limit-consecutive');
    expect(b).toHaveLength(1);
    expect(b[0]?.windowStart).toBe(at(2, '06:00'));
    expect(normal(r.breaches, 'normal-limit-times')).toEqual([]);
  });

  it('a night shift over midnight and a long shift starting after the next midnight are on consecutive days @unverified', () => {
    // Shift 1: day 0 23:00 to day 1 13:45 (14 h 15 work). Shift 2: day 2 00:30 to 15:15 (14 h 15 work).
    const ev = schedule('16:00', [
      ['r', '23:00'],
      ['w', '04:00'],
      ['r', '04:15'],
      ['w', '09:00'],
      ['r', '09:15'],
      ['w', '13:45'],
      ['r', '00:30'],
      ['w', '05:30'],
      ['r', '05:45'],
      ['w', '10:45'],
      ['r', '11:00'],
      ['w', '15:15'],
      ['r', '23:00'],
    ]);
    const b = normal(evaluate(ev, ctx(afm())).breaches, 'normal-limit-consecutive');
    expect(b).toHaveLength(1);
    expect(b[0]?.windowStart).toBe(at(2, '00:30'));
  });

  it('written mode: work rounds outward before the normal limit is compared', () => {
    // 13 h 50 of work by the minute; written, 05:55 rounds to 05:45, 10:55 to 11:00 and 20:20 to 20:30: 14 h 15.
    const ev = [
      ...schedule('22:00', [['r', '05:55'], ['w', '10:55'], ['r', '11:15'], ['w', '16:15'], ['r', '16:30'], ['w', '20:20'], ['r', '06:00']], { day: -1 }),
      ...schedule('06:00', LONG, { day: 1 }),
    ];
    expect(normal(evaluate(ev, ctx(afm(), 'electronic')).breaches)).toEqual([]);
    expect(normal(evaluate(ev, ctx(afm(), 'written')).breaches, 'normal-limit-consecutive')).toHaveLength(1);
  });
});

describe('AFM: forecast', () => {
  it('after three long days in the last 7 days, the 24 h limit binds at the 14 h normal limit', () => {
    const ev = days('LSLSLS');
    const now = at(6, '06:00');
    const f = forecast(ev, ctx(afm()), now);
    expect(f.status).toBe('ok');
    const times = f.limits.find((l) => l.kind === 'normal_limit' && l.requirementId === 'normal-limit-times');
    expect(times?.minutesUntilBreach).toBe(840);
    const max = f.limits.find((l) => l.kind === 'max_work' && l.ruleId === 'afm-1440m');
    expect(max?.minutesUntilBreach).toBe(930);
  });

  it('with no long days, the normal limit does not bind and the 15 h 30 maximum does', () => {
    const f = forecast(days('SSSSSS'), ctx(afm()), at(6, '06:00'));
    expect(f.limits.find((l) => l.kind === 'normal_limit' && l.requirementId === 'normal-limit-times')).toBeUndefined();
    expect(f.limits.find((l) => l.kind === 'max_work' && l.ruleId === 'afm-1440m')?.minutesUntilBreach).toBe(930);
  });

  it('the day after a long day, the consecutive-days condition binds at 14 h @unverified', () => {
    const f = forecast(days('SSL'), ctx(afm()), at(3, '06:00'));
    expect(f.limits.find((l) => l.kind === 'normal_limit' && l.requirementId === 'normal-limit-consecutive')?.minutesUntilBreach).toBe(840);
  });
});

describe('AFM: changing work and rest hours option (HVNL s263(1)(b) as in force 31 Jul 2026)', () => {
  it('changing from AFM to Standard Hours without a 48 h reset rest break is flagged', () => {
    const ev = days('SS');
    const r = evaluate(ev, ctx(afm(), 'electronic', 'Australia/Brisbane', { schemeChanges: [{ at: at(1, '20:00'), scheme: STANDARD_SOLO }] }));
    expect(r.breaches.filter((b) => b.kind === 'scheme_switch')).toHaveLength(1);
  });

  it('after a 48 h reset rest break the change is allowed', () => {
    // Rest from day 0 11:00 to day 2 11:00 = 48 h.
    const ev: WorkRestEvent[] = [
      ...schedule('22:00', [['r', '06:00'], ['w', '11:00']], { day: -1 }),
      { start: at(0, '11:00'), end: at(2, '11:00'), kind: 'rest', restLocation: 'stationary_out_of_vehicle' },
    ];
    const r = evaluate(ev, ctx(afm(), 'electronic', 'Australia/Brisbane', { schemeChanges: [{ at: at(1, '12:00'), scheme: STANDARD_SOLO }] }));
    expect(r.breaches.filter((b) => b.kind === 'scheme_switch')).toEqual([]);
  });
});
