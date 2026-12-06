import { StyleSheet, Text, View } from 'react-native';
import { describeSlots, type Slot } from '../lib/timeline';
import { formatLocalTime } from '../lib/tz';
import { colors } from './theme';
import { useLayout } from './useLayout';

const COLOR: Record<Slot['state'], string> = { work: colors.work, rest: colors.rest, none: colors.none, future: colors.future };
const LABEL: Record<Slot['state'], string> = { work: 'work', rest: 'rest', none: 'not recorded', future: 'later' };

/**
 * Per-block test hooks exist only under Jest. In app builds the 96 blocks carry no id or label, so they do not
 * appear in the Android/iOS accessibility tree at all; screen readers get the one summary label instead.
 */
const EXPOSE_BLOCKS = process.env.NODE_ENV === 'test';

/**
 * Today's timeline in 15-minute blocks (base time zone): 4 blocks per hour; 12 hours per row (24 on wide tablets).
 * Screen readers get one summary sentence for the whole day; the blocks are hidden from them (tests query the
 * blocks with includeHiddenElements).
 * "Not recorded" blocks are half height, so they differ from rest by shape as well as colour.
 */
export function Timeline({ slots, timeZone, nowMs }: { slots: Slot[]; timeZone: string; nowMs: number }) {
  const { hoursPerRow, uiScale } = useLayout();
  const blockH = Math.round(34 * uiScale * (uiScale > 1 ? 1.25 : 1));
  const hours: Slot[][] = [];
  for (let i = 0; i < slots.length; i += 4) hours.push(slots.slice(i, i + 4));
  const rows: Slot[][][] = [];
  for (let i = 0; i < hours.length; i += hoursPerRow) rows.push(hours.slice(i, i + hoursPerRow));
  const summary = describeSlots(slots, (ms) => formatLocalTime(timeZone, ms), nowMs);
  return (
    <View style={styles.wrap} testID="timeline" accessible accessibilityRole="image" accessibilityLabel={summary}>
      {rows.map((row, r) => (
        <View key={r} style={styles.row} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {row.map((hour, h) => (
            <View key={h} style={styles.hour}>
              <View style={[styles.blocks, { height: blockH }]}>
                {hour.map((s) => (
                  <View key={s.start} {...(EXPOSE_BLOCKS ? { testID: `slot-${formatLocalTime(timeZone, s.start)}`, accessibilityLabel: `${formatLocalTime(timeZone, s.start)} ${LABEL[s.state]}` } : {})} style={[styles.block, { backgroundColor: COLOR[s.state], height: s.state === 'none' ? Math.round(blockH * 0.4) : blockH }]} />
                ))}
              </View>
              <Text style={styles.hourLabel}>{formatLocalTime(timeZone, hour[0]?.start ?? 0).slice(0, 2)}</Text>
            </View>
          ))}
        </View>
      ))}
      <View style={styles.legend} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {(['work', 'rest', 'none'] as const).map((k) => (
          <View key={k} style={styles.legendItem}>
            <View style={[styles.swatch, { backgroundColor: COLOR[k] }, k === 'none' && { height: 6 }]} />
            <Text style={styles.legendText}>{LABEL[k]}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  row: { flexDirection: 'row', gap: 2 },
  hour: { flex: 1, gap: 2 },
  blocks: { flexDirection: 'row', gap: 1, height: 34, alignItems: 'flex-end' },
  block: { flex: 1, borderRadius: 2, height: 34 },
  hourLabel: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  legend: { flexDirection: 'row', gap: 14, flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  swatch: { width: 14, height: 14, borderRadius: 2 },
  legendText: { color: colors.muted, fontSize: 14 },
});
