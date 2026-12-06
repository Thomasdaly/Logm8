import { formatHours, type AfmHours, type AfmHoursRow } from '@logm8/rules-engine';

/**
 * Text-field state of the AFM hours form (one row per line of the certificate's "Table 1 - Permitted Work and
 * Rest Hours Limits"). Pure conversion to and from AfmHours; the rules engine checks the result.
 */
export interface AfmRowDraft {
  period: string;
  periodUnit: 'hours' | 'days';
  maxWork: string;
  minRest: string;
  /** "which includes [count] period(s) of [hours] continuous hours of stationary rest" */
  continuousHours: string;
  continuousCount: string;
  nightRestBreaks: string;
  /** Certificate condition: relevant major rest break for this period, in hours (24 h periods or longer). */
  majorRestHours: string;
  /** Footnote "Normal operating limit of [hours] ... exceeded no more than [times] times in any [days]-day period". */
  normalLimit: boolean;
  normalHours: string;
  normalTimes: string;
  normalDays: string;
  normalNotConsecutive: boolean;
}

export interface AfmDraft {
  accreditationNumber: string;
  /** DD/MM/YYYY as printed on the certificate. */
  expires: string;
  rows: AfmRowDraft[];
}

export function emptyRow(): AfmRowDraft {
  return {
    period: '',
    periodUnit: 'hours',
    maxWork: '',
    minRest: '',
    continuousHours: '',
    continuousCount: '1',
    nightRestBreaks: '',
    majorRestHours: '',
    normalLimit: false,
    normalHours: '',
    normalTimes: '',
    normalDays: '7',
    normalNotConsecutive: true,
  };
}

export function emptyDraft(): AfmDraft {
  return { accreditationNumber: '', expires: '', rows: [emptyRow()] };
}

/**
 * Hours as printed or typed: "15", "15.5", "15:30", "15h30", "15 hours 30 minutes", "5 h 15 min", "30 min".
 * Returns whole minutes, or null if the text is not a duration. Empty text is null.
 */
export function parseHours(text: string): number | null {
  const t = text.trim().toLowerCase();
  if (t.length === 0) return null;
  let m = /^(\d{1,3})(?:[.,](\d+))?$/.exec(t);
  if (m) {
    const min = Math.round(Number(`${m[1]}.${m[2] ?? '0'}`) * 60);
    return min;
  }
  m = /^(\d{1,3}):(\d{2})$/.exec(t);
  if (m) return Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
  m = /^(?:(\d{1,3})\s*(?:h|hr|hrs|hour|hours))?\s*(?:(\d{1,2})\s*(?:m|min|mins|minute|minutes))?$/.exec(t);
  if (m && (m[1] !== undefined || m[2] !== undefined)) {
    const mins = Number(m[2] ?? 0);
    return mins < 60 ? Number(m[1] ?? 0) * 60 + mins : null;
  }
  return null;
}

function parseCount(text: string): number | null {
  const t = text.trim();
  return /^\d{1,3}$/.test(t) ? Number(t) : null;
}

/** "06/12/2027" -> "2027-12-06". */
export function parseCertDate(text: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export type DraftResult = { ok: true; hours: AfmHours } | { ok: false; errors: string[] };

/** Convert the form to AfmHours. Field-level problems are reported here; the engine checks the rest. */
export function draftToHours(draft: AfmDraft, twoUp: boolean, enteredOn: string): DraftResult {
  const errors: string[] = [];
  const rows: AfmHoursRow[] = [];
  draft.rows.forEach((d, i) => {
    const n = `Row ${i + 1}`;
    const pv = d.period.trim();
    const periodMin = pv === '' ? null : d.periodUnit === 'days' ? (parseCount(pv) ?? NaN) * 1440 : parseHours(pv);
    if (periodMin === null || !Number.isFinite(periodMin) || periodMin <= 0) {
      errors.push(`${n}: enter the period ("In any period of ..."), e.g. 24 hours or 14 days.`);
      return;
    }
    const row: AfmHoursRow = { period: periodMin };
    const opt = (text: string, label: string): number | undefined => {
      if (text.trim() === '') return undefined;
      const v = parseHours(text);
      if (v === null) errors.push(`${n}: "${text}" is not a time for ${label}. Use hours and minutes, e.g. 15:30.`);
      return v ?? undefined;
    };
    const maxWork = opt(d.maxWork, 'maximum work');
    if (maxWork !== undefined) row.maxWork = maxWork;
    const minRest = opt(d.minRest, 'minimum rest');
    if (minRest !== undefined) row.minRest = minRest;
    const cont = opt(d.continuousHours, 'continuous stationary rest');
    if (cont !== undefined) {
      const count = parseCount(d.continuousCount || '1');
      if (count === null || count < 1) errors.push(`${n}: the number of continuous rest periods must be a whole number.`);
      else row.continuousStationary = { minutes: cont, count };
    }
    if (d.nightRestBreaks.trim() !== '') {
      const c = parseCount(d.nightRestBreaks);
      if (c === null || c < 1) errors.push(`${n}: the number of night rest breaks must be a whole number.`);
      else row.nightRestBreaks = c;
    }
    const major = opt(d.majorRestHours, 'the relevant major rest break');
    if (major !== undefined) row.relevantMajorRest = major;
    if (d.normalLimit) {
      const hours = parseHours(d.normalHours);
      const times = parseCount(d.normalTimes);
      const days = parseCount(d.normalDays);
      if (hours === null) errors.push(`${n}: enter the normal operating limit in hours.`);
      if (times === null) errors.push(`${n}: enter how many times the normal limit can be exceeded.`);
      if (days === null || days < 1) errors.push(`${n}: enter the number of days for the normal limit (e.g. 7).`);
      if (hours !== null && times !== null && days !== null && days >= 1) {
        row.normalLimit = { minutes: hours, maxTimes: times, inPeriod: days * 1440, notOnConsecutiveDays: d.normalNotConsecutive };
      }
    }
    rows.push(row);
  });
  let expires: string | undefined;
  if (draft.expires.trim() !== '') {
    const e = parseCertDate(draft.expires);
    if (!e) errors.push('Enter the expiry date as DD/MM/YYYY.');
    else expires = e;
  }
  if (errors.length > 0) return { ok: false, errors };
  const acc = draft.accreditationNumber.trim();
  return {
    ok: true,
    hours: { arrangement: twoUp ? 'two_up' : 'solo', enteredOn, rows, ...(acc ? { accreditationNumber: acc } : {}), ...(expires ? { expires } : {}) },
  };
}

function hoursText(min: number | undefined): string {
  if (min === undefined) return '';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? String(h) : `${h}:${String(m).padStart(2, '0')}`;
}

/** Back to the form, for editing saved hours. */
export function hoursToDraft(h: AfmHours): AfmDraft {
  const [y, mo, d] = (h.expires ?? '').split('-');
  return {
    accreditationNumber: h.accreditationNumber ?? '',
    expires: h.expires ? `${d}/${mo}/${y}` : '',
    rows: h.rows.map((r) => {
      const days = r.period >= 1440 && r.period % 1440 === 0 && r.period > 1440;
      return {
        period: days ? String(r.period / 1440) : hoursText(r.period),
        periodUnit: days ? 'days' : 'hours',
        maxWork: hoursText(r.maxWork),
        minRest: hoursText(r.minRest),
        continuousHours: hoursText(r.continuousStationary?.minutes),
        continuousCount: String(r.continuousStationary?.count ?? 1),
        nightRestBreaks: r.nightRestBreaks ? String(r.nightRestBreaks) : '',
        majorRestHours: hoursText(r.relevantMajorRest),
        normalLimit: r.normalLimit !== undefined,
        normalHours: hoursText(r.normalLimit?.minutes),
        normalTimes: r.normalLimit ? String(r.normalLimit.maxTimes) : '',
        normalDays: r.normalLimit ? String(r.normalLimit.inPeriod / 1440) : '7',
        normalNotConsecutive: r.normalLimit?.notOnConsecutiveDays ?? true,
      };
    }),
  };
}

/** One-line summary of saved AFM hours, e.g. for settings. */
export function summariseHours(h: AfmHours): string {
  const rows = [...h.rows].sort((a, b) => a.period - b.period);
  return rows
    .map((r) => {
      const p = r.period >= 1440 && r.period % 1440 === 0 ? (r.period === 1440 ? '24 h' : `${r.period / 1440} days`) : formatHours(r.period);
      return `${p}: ${r.maxWork !== undefined ? `work ≤ ${formatHours(r.maxWork)}` : 'no work limit'}${r.minRest !== undefined ? `, rest ≥ ${formatHours(r.minRest)}` : ''}`;
    })
    .join(' · ');
}
