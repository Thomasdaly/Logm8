import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CorrectionSheet } from '../components/CorrectionSheet';
import { colors, common } from '../components/theme';
import { Button, ScreenScroll } from '../components/ui';
import { groupHistory, rowDuration, rowTitle } from '../lib/history';
import type { StateEntry } from '../lib/projection';
import { restPlaceLabel } from '../lib/restPlaces';
import { useController, useSnapshot } from '../state/AppProvider';

/** The log, grouped by day. Entries are never edited: "Correct" adds a correction entry with a reason. */
export function HistoryScreen() {
  const snap = useSnapshot();
  const controller = useController();
  const [target, setTarget] = useState<StateEntry | null>(null);

  if (!snap.profile) return null;
  const tz = snap.profile.baseTimeZone;
  const days = groupHistory(snap.entries, tz);
  const corrections = snap.events.filter((e) => e.type === 'correction');

  return (
    <>
      <ScreenScroll testID="history">
        <Text style={common.muted}>Original entries are never changed or removed. A correction is added as a new entry with your reason ({corrections.length} so far).</Text>
        {days.length === 0 ? <Text style={common.muted}>Nothing logged yet.</Text> : null}
        {days.map((day) => (
          <View key={day.key} style={{ gap: 8 }}>
            <Text style={styles.day} accessibilityRole="header">
              {day.title}
            </Text>
            {day.rows.map((r) => {
              const e = r.entry;
              const tags = [rowDuration(r, snap.nowMs), e.state === 'rest' ? restPlaceLabel(e.restLocation) : null, e.correctedBySeq ? '(corrected)' : null, e.source === 'suggestion' ? '(from a suggestion)' : e.source === 'watch' ? '(from the watch)' : null].filter(Boolean).join('  ·  ');
              return (
                <View key={e.seq} style={[common.card, styles.row]} testID={`history-row-${e.seq}`}>
                  <View style={[styles.bar, { backgroundColor: e.state === 'work' ? colors.work : colors.rest }]} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.title}>{rowTitle(r, tz)}</Text>
                    {tags ? <Text style={common.muted}>{tags}</Text> : null}
                  </View>
                  <View>
                    <Button title="Correct" tone="ghost" small onPress={() => setTarget(e)} testID={`correct-${e.seq}`} accessibilityHint={`Correct ${rowTitle(r, tz)}`} />
                  </View>
                </View>
              );
            })}
          </View>
        ))}
      </ScreenScroll>
      <CorrectionSheet target={target} entries={snap.entries} timeZone={tz} nowMs={snap.nowMs} twoUp={snap.profile.twoUp} onSubmit={(seq, reason, change) => controller.correct(seq, reason, change)} onClose={() => setTarget(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  day: { color: colors.text, fontSize: 18, fontWeight: '700', marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bar: { width: 6, alignSelf: 'stretch', borderRadius: 3 },
  title: { color: colors.text, fontSize: 17, fontWeight: '600' },
});
