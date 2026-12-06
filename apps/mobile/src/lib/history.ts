import type { RestLocation } from '@logm8/rules-engine';
import type { StateEntry } from './projection';
import { restPlaceLabel } from './restPlaces';
import { formatLocalDay, formatLocalTime, localDateKey } from './tz';
import type { DriverState } from './types';

export interface HistoryRow {
  entry: StateEntry;
  startMs: number;
  /** Start of the next entry; null = still going ("now"). */
  endMs: number | null;
}

export interface HistoryDay {
  key: string;
  title: string;
  rows: HistoryRow[];
}

/** History rows (state, start, end or "now", rest place) grouped by base-time day, newest first. */
export function groupHistory(entries: readonly StateEntry[], timeZone: string, limit = 60): HistoryDay[] {
  const rows: HistoryRow[] = entries.map((e, i) => {
    const next = entries[i + 1];
    return { entry: e, startMs: Date.parse(e.at), endMs: next ? Date.parse(next.at) : null };
  });
  const days: HistoryDay[] = [];
  for (const r of rows.reverse().slice(0, limit)) {
    const key = localDateKey(timeZone, r.startMs);
    let day = days[days.length - 1];
    if (!day || day.key !== key) {
      day = { key, title: formatLocalDay(timeZone, r.startMs), rows: [] };
      days.push(day);
    }
    day.rows.push(r);
  }
  return days;
}

export const STATE_NAME: Record<DriverState, string> = { work: 'Work', rest: 'Rest' };

/** "Work from 06:00 to 07:00" / "Rest from 07:00 to now". */
export function rowTitle(r: HistoryRow, timeZone: string): string {
  return `${STATE_NAME[r.entry.state]} from ${formatLocalTime(timeZone, r.startMs)} to ${r.endMs === null ? 'now' : formatLocalTime(timeZone, r.endMs)}`;
}

/** A proposed correction, built up in the correction sheet before anything is saved. */
export interface CorrectionDraft {
  offsetMin: number;
  state: DriverState;
  restLocation: RestLocation | null;
}

export function initialDraft(e: StateEntry): CorrectionDraft {
  return { offsetMin: 0, state: e.state, restLocation: e.state === 'rest' ? (e.restLocation ?? 'stationary_out_of_vehicle') : null };
}

export function draftChanged(e: StateEntry, d: CorrectionDraft): boolean {
  return d.offsetMin !== 0 || d.state !== e.state || (d.state === 'rest' && d.restLocation !== (e.restLocation ?? 'stationary_out_of_vehicle'));
}

function describe(state: DriverState, loc: RestLocation | null, ms: number, timeZone: string, withPlace: boolean): string {
  const place = withPlace && state === 'rest' ? ` (${restPlaceLabel(loc).toLowerCase()})` : '';
  return `${STATE_NAME[state]}${place} from ${formatLocalTime(timeZone, ms)}`;
}

/**
 * The preview shown before a correction is saved, e.g. "Rest from 23:16, was 23:31" or
 * "Work from 07:00, was Rest from 07:00". Only the parts that change are repeated after "was".
 */
export function correctionPreview(e: StateEntry, d: CorrectionDraft, timeZone: string): string {
  const oldMs = Date.parse(e.at);
  const newMs = oldMs + d.offsetMin * 60_000;
  const oldLoc = e.state === 'rest' ? (e.restLocation ?? 'stationary_out_of_vehicle') : null;
  const placeChanged = d.state === 'rest' && e.state === 'rest' && d.restLocation !== oldLoc;
  const now = describe(d.state, d.restLocation, newMs, timeZone, placeChanged || (d.state === 'rest' && d.state !== e.state));
  if (d.state === e.state && !placeChanged) return `${now}, was ${formatLocalTime(timeZone, oldMs)}`;
  return `${now}, was ${describe(e.state, oldLoc, oldMs, timeZone, placeChanged)}`;
}

/**
 * How far an entry's start may move: after the previous entry and before the next one (or now), so a correction
 * can never reorder the record or put an entry in the future.
 */
export function shiftBounds(entries: readonly StateEntry[], seq: number, nowMs: number): { minMs: number; maxMs: number } {
  const i = entries.findIndex((x) => x.seq === seq);
  const prev = entries[i - 1];
  const next = entries[i + 1];
  return { minMs: prev ? Date.parse(prev.at) + 60_000 : -Infinity, maxMs: (next ? Date.parse(next.at) : nowMs) - 60_000 };
}

/** "1 h 16 min", "16 min", "under 1 min" (to the next entry, or to now). */
export function rowDuration(r: HistoryRow, nowMs: number): string {
  const min = Math.floor(((r.endMs ?? nowMs) - r.startMs) / 60_000);
  if (min < 1) return 'under 1 min';
  const h = Math.floor(min / 60);
  return h > 0 ? `${h} h ${min % 60} min` : `${min} min`;
}
