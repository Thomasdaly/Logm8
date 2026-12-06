import type { NormalLimit, RestRequirement, RuleDefinition, SchemeDefinition } from '@logm8/shared';
import { validateScheme } from './schemeValidation.js';

/**
 * Advanced Fatigue Management (AFM) hours, as printed in "Table 1 - Permitted Work and Rest Hours Limits" of an
 * operator's AFM Certificate of Accreditation. AFM hours are operator-specific: there is no national table, so
 * the driver enters the rows of their operator's certificate and the app builds a scheme from them.
 *
 * AFM is transitional: no new AFM accreditations from 1 Aug 2026; existing ones run until they expire or are
 * cancelled (see docs/RULES_SOURCES.md "AFM").
 *
 * JSON-serialisable: stored in the driver's profile.
 */
export interface AfmHoursRow {
  /** "In any period of ..." in minutes (multiple of 15). */
  period: number;
  /** "... a driver must not work for more than ..." in minutes. */
  maxWork?: number;
  /** "... a driver must not rest for less than ..." in minutes (total rest in the period). */
  minRest?: number;
  /** "... which includes `count` period(s) of `minutes` continuous [hours] of stationary rest". */
  continuousStationary?: { minutes: number; count: number };
  /** "This rest requirement must include a total of N night rest breaks". */
  nightRestBreaks?: number;
  /** Footnote condition on maxWork, e.g. "Normal operating limit of 14 hours ... exceeded no more than 3 times in any 7-day period and must not be on consecutive days". */
  normalLimit?: NormalLimit;
  /**
   * Certificate condition "A relevant major rest break for periods of ... is any rest period of at least X continuous
   * hours of stationary rest", in minutes. Only for periods of 24 h or more; without it the period is counted from
   * the end of any rest (more periods are checked: conservative).
   */
  relevantMajorRest?: number;
}

export interface AfmHours {
  arrangement: 'solo' | 'two_up';
  /** Accreditation number on the certificate (optional, shown in the scheme name/sources). */
  accreditationNumber?: string;
  /** Certificate expiry date, YYYY-MM-DD (optional). */
  expires?: string;
  /** Date (YYYY-MM-DD) the driver entered or last checked these hours against the certificate. */
  enteredOn: string;
  rows: AfmHoursRow[];
}

export type AfmBuildResult = { ok: true; scheme: SchemeDefinition } | { ok: false; errors: string[] };

/** HVNL s263(5) (as in force 31 Jul 2026, continued for existing accreditations): 48 continuous hours. */
const RESET_REST_MINUTES = 2880;

/** "5h15", "24h", "14 days". */
export function formatPeriod(min: number): string {
  if (min >= 1440 && min % 1440 === 0) return min === 1440 ? '24 h' : `${min / 1440} days`;
  return formatHours(min);
}

/** "15 h 30 min", "7 h", "15 min". */
export function formatHours(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

const isPosInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0;

function rowErrors(r: AfmHoursRow, label: string): string[] {
  const errors: string[] = [];
  if (!isPosInt(r.period) || r.period % 15 !== 0) return [`${label}: the period must be a whole number of 15-minute blocks.`];
  const p = formatPeriod(r.period);
  if (r.maxWork === undefined && r.minRest === undefined && !r.continuousStationary && !r.nightRestBreaks) {
    errors.push(`${label}: enter the maximum work and/or minimum rest for ${p}.`);
  }
  if (r.maxWork !== undefined && (!isPosInt(r.maxWork) || r.maxWork > r.period)) errors.push(`In any ${p}: maximum work must be more than 0 and no longer than ${p}.`);
  if (r.minRest !== undefined && (!isPosInt(r.minRest) || r.minRest < 15 || r.minRest > r.period)) errors.push(`In any ${p}: minimum rest must be at least 15 min and no longer than ${p}.`);
  if (isPosInt(r.maxWork) && isPosInt(r.minRest) && r.maxWork + r.minRest > r.period) {
    errors.push(`In any ${p}: ${formatHours(r.maxWork)} work plus ${formatHours(r.minRest)} rest is more than ${p}. Check the row against the certificate.`);
  }
  const cs = r.continuousStationary;
  if (cs) {
    if (!isPosInt(cs.minutes) || cs.minutes < 15 || !isPosInt(cs.count)) errors.push(`In any ${p}: the continuous stationary rest needs a length (at least 15 min) and a number of periods.`);
    else {
      if (cs.minutes * cs.count > r.period) errors.push(`In any ${p}: ${cs.count} × ${formatHours(cs.minutes)} continuous rest does not fit in ${p}.`);
      if (isPosInt(r.minRest) && cs.minutes * cs.count > r.minRest) errors.push(`In any ${p}: the continuous rest it "includes" (${cs.count} × ${formatHours(cs.minutes)}) is more than the minimum rest (${formatHours(r.minRest)}).`);
    }
  }
  if (r.nightRestBreaks !== undefined && (!isPosInt(r.nightRestBreaks) || r.nightRestBreaks * 1440 > r.period + 1440)) {
    errors.push(`In any ${p}: the number of night rest breaks must be a whole number that fits in the period.`);
  }
  const nl = r.normalLimit;
  if (nl) {
    if (!isPosInt(r.maxWork)) errors.push(`In any ${p}: a normal operating limit needs a maximum work time.`);
    else if (!isPosInt(nl.minutes) || nl.minutes >= r.maxWork) errors.push(`In any ${p}: the normal operating limit must be less than the maximum work (${formatHours(r.maxWork)}).`);
    if (typeof nl.maxTimes !== 'number' || !Number.isInteger(nl.maxTimes) || nl.maxTimes < 0) errors.push(`In any ${p}: "exceeded no more than N times" must be a whole number.`);
    if (!isPosInt(nl.inPeriod) || nl.inPeriod % 1440 !== 0) errors.push(`In any ${p}: the normal-limit look-back must be a whole number of days.`);
  }
  if (r.relevantMajorRest !== undefined) {
    if (r.period < 1440) errors.push(`In any ${p}: periods under 24 h are always counted from the end of any rest, so they have no relevant major rest break.`);
    else if (!isPosInt(r.relevantMajorRest) || r.relevantMajorRest < 300 || r.relevantMajorRest > r.period) {
      errors.push(`In any ${p}: the relevant major rest break must be at least 5 continuous hours (HVNL s221) and fit in the period.`);
    }
  }
  return errors;
}

function ruleFor(r: AfmHoursRow, source: string): RuleDefinition {
  const p = formatPeriod(r.period);
  const parts: string[] = [];
  const minRest: RestRequirement[] = [];
  if (r.maxWork !== undefined) {
    parts.push(`max ${formatHours(r.maxWork)} work${r.normalLimit ? ` (normal limit ${formatHours(r.normalLimit.minutes)}, over it no more than ${r.normalLimit.maxTimes} times in ${formatPeriod(r.normalLimit.inPeriod)}${r.normalLimit.notOnConsecutiveDays ? ', not on consecutive days' : ''})` : ''}`);
  }
  if (r.minRest !== undefined) {
    minRest.push({ id: 'rest-total', description: `${formatHours(r.minRest)} rest time`, total: r.minRest, minBlock: 15, continuous: false, stationary: false });
  }
  const cs = r.continuousStationary;
  if (cs) {
    const d = cs.count === 1 ? `${formatHours(cs.minutes)} continuous stationary rest` : `${cs.count} periods of ${formatHours(cs.minutes)} continuous stationary rest`;
    minRest.push({ id: 'rest-continuous-stationary', description: d, total: cs.minutes, minBlock: cs.minutes, continuous: true, stationary: true, ...(cs.count > 1 ? { count: cs.count } : {}) });
  }
  if (r.nightRestBreaks) {
    minRest.push({
      id: 'night-rest',
      description: `${r.nightRestBreaks} night rest break${r.nightRestBreaks === 1 ? '' : 's'}`,
      total: 420,
      minBlock: 420,
      continuous: true,
      stationary: true,
      nightRest: true,
      ...(r.nightRestBreaks > 1 ? { count: r.nightRestBreaks } : {}),
    });
  }
  if (minRest.length > 0) parts.push(minRest.map((q) => q.description).join(', including '));
  const rule: RuleDefinition = {
    id: `afm-${r.period}m`,
    description: `In any ${p}: ${parts.join('; ')}`,
    period: r.period,
    countFrom: r.relevantMajorRest !== undefined && r.period >= 1440 ? 'relevant_major_rest' : 'any_rest',
    source,
  };
  if (rule.countFrom === 'relevant_major_rest') rule.majorRest = [{ minContinuous: r.relevantMajorRest ?? 0, stationary: true }];
  if (r.maxWork !== undefined) rule.maxWork = { minutes: r.maxWork, measure: 'work', ...(r.normalLimit ? { normalLimit: { ...r.normalLimit } } : {}) };
  if (minRest.length > 0) rule.minRest = minRest;
  return rule;
}

/**
 * Build a scheme from AFM certificate hours. Pure. The result is checked by the same validator as every other
 * scheme. Leaving AFM hours needs a 48 h reset rest break (switchingOut = reset_only; see RULES_SOURCES.md U9).
 */
export function buildAfmScheme(h: AfmHours): AfmBuildResult {
  const errors: string[] = [];
  if (h.arrangement !== 'solo' && h.arrangement !== 'two_up') errors.push('Choose solo or two-up.');
  if (typeof h.enteredOn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(h.enteredOn)) errors.push('enteredOn must be a YYYY-MM-DD date.');
  if (h.expires !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(h.expires)) errors.push('The expiry date must be a date (YYYY-MM-DD).');
  if (!Array.isArray(h.rows) || h.rows.length === 0) errors.push('Enter at least one row from Table 1 of the AFM certificate.');
  else {
    const seen = new Set<number>();
    h.rows.forEach((r, i) => {
      errors.push(...rowErrors(r, `Row ${i + 1}`));
      if (seen.has(r.period)) errors.push(`The period ${formatPeriod(r.period)} is entered more than once.`);
      seen.add(r.period);
    });
  }
  if (errors.length > 0) return { ok: false, errors };

  const cert = `AFM Certificate of Accreditation${h.accreditationNumber ? ` ${h.accreditationNumber}` : ''}, Table 1 - Permitted Work and Rest Hours Limits (entered by the driver)`;
  const scheme: SchemeDefinition = {
    schemaVersion: 1,
    id: h.arrangement === 'solo' ? 'afm-solo' : 'afm-two-up',
    name: `Advanced Fatigue Management - ${h.arrangement === 'solo' ? 'solo' : 'two-up'} (transitional, operator's AFM hours)`,
    family: 'afm',
    arrangement: h.arrangement,
    version: `afm-${h.enteredOn}`,
    verifiedOn: h.enteredOn,
    sources: [cert, 'https://www.nhvr.gov.au/safety-accreditation-compliance/fatigue-management/advanced-fatigue-management'],
    switchingOut: 'reset_only',
    resetRestMinutes: RESET_REST_MINUTES,
    rules: [...h.rows].sort((a, b) => a.period - b.period).map((r) => ruleFor(r, cert)),
  };
  const v = validateScheme(scheme);
  return v.ok ? { ok: true, scheme: v.scheme } : { ok: false, errors: v.errors };
}
