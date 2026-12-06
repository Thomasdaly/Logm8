import { describeSlots, type Slot } from '../src/lib/timeline';
import { correctionPreview, groupHistory, initialDraft, rowTitle, shiftBounds } from '../src/lib/history';
import type { StateEntry } from '../src/lib/projection';
import { formatLocalTime } from '../src/lib/tz';

const TZ = 'Australia/Brisbane';
const fmt = (ms: number) => formatLocalTime(TZ, ms);
const MIDNIGHT = Date.UTC(2026, 10, 15, 14, 0); // 2026-11-16 00:00 Brisbane
const Q = 15 * 60_000;

function slots(states: Slot['state'][]): Slot[] {
  return states.map((state, i) => ({ start: MIDNIGHT + i * Q, state }));
}

describe('timeline summary for screen readers', () => {
  it('reads the day as runs, not 96 blocks', () => {
    const s = slots([...Array<Slot['state']>(2).fill('rest'), ...Array<Slot['state']>(22).fill('none'), ...Array<Slot['state']>(4).fill('work'), ...Array<Slot['state']>(68).fill('future')]);
    expect(describeSlots(s, fmt, MIDNIGHT + 27 * Q + 60_000)).toBe('Today: Rest 00:00 to 00:30, then nothing recorded 00:30 to 06:00, then Work 06:00 to now.');
  });

  it('ends a finished run at its time and says when nothing is recorded yet', () => {
    expect(describeSlots(slots(['rest', 'rest', 'none', 'future']), fmt, MIDNIGHT + 3 * Q)).toBe('Today: Rest 00:00 to 00:30, then nothing recorded 00:30 to 00:45.');
    expect(describeSlots(slots(['future', 'future']), fmt, MIDNIGHT)).toBe('Today: nothing recorded yet.');
  });
});

const entries: StateEntry[] = [
  { seq: 2, state: 'rest', at: '2026-11-15T12:00:00.000Z', restLocation: 'sleeper_berth_stationary', source: 'manual' }, // 15/11 22:00
  { seq: 3, state: 'work', at: '2026-11-15T20:00:00.000Z', source: 'manual' }, // 16/11 06:00
  { seq: 4, state: 'rest', at: '2026-11-15T21:31:00.000Z', source: 'watch' }, // 16/11 07:31
];

describe('History rows', () => {
  it('groups newest first by base-time day with start, end or now', () => {
    const days = groupHistory(entries, TZ);
    expect(days.map((d) => d.title)).toEqual(['Mon 16 Nov', 'Sun 15 Nov']);
    expect(days[0]!.rows.map((r) => rowTitle(r, TZ))).toEqual(['Rest from 07:31 to now', 'Work from 06:00 to 07:31']);
    expect(rowTitle(days[1]!.rows[0]!, TZ)).toBe('Rest from 22:00 to 06:00');
  });

  it('previews a correction as "Rest from 07:16, was 07:31"', () => {
    const e = entries[2]!;
    expect(correctionPreview(e, { ...initialDraft(e), offsetMin: -15 }, TZ)).toBe('Rest from 07:16, was 07:31');
    expect(correctionPreview(e, { ...initialDraft(e), state: 'work', restLocation: null }, TZ)).toBe('Work from 07:31, was Rest from 07:31');
  });

  it('a correction stays between the neighbouring entries and not in the future', () => {
    const now = Date.parse('2026-11-15T22:00:00.000Z');
    expect(shiftBounds(entries, 3, now)).toEqual({ minMs: Date.parse('2026-11-15T12:01:00.000Z'), maxMs: Date.parse('2026-11-15T21:30:00.000Z') });
    expect(shiftBounds(entries, 4, now).maxMs).toBe(now - 60_000);
  });
});
