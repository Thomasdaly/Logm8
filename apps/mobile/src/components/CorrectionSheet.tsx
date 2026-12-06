import type { RestLocation } from '@logm8/rules-engine';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { type CorrectionDraft, STATE_NAME, correctionPreview, draftChanged, initialDraft, shiftBounds } from '../lib/history';
import type { StateEntry } from '../lib/projection';
import { REST_PLACES } from '../lib/restPlaces';
import { formatLocalTime } from '../lib/tz';
import type { ActionResult } from '../state/controller';
import { colors, common } from './theme';
import { Button, Chip, RadioGroup } from './ui';
import { useInsets } from './useLayout';

export type CorrectionChange = { void: true } | { state: 'work' | 'rest'; at: number; restLocation?: RestLocation };

interface Props {
  target: StateEntry | null;
  entries: readonly StateEntry[];
  timeZone: string;
  nowMs: number;
  twoUp: boolean;
  onSubmit: (seq: number, reason: string, change: CorrectionChange) => Promise<ActionResult>;
  onClose: () => void;
}

const STEPS = [
  { min: -15, label: '−15 min', testID: 'correct-earlier' },
  { min: -5, label: '−5', testID: 'correct-earlier-5' },
  { min: 5, label: '+5', testID: 'correct-later-5' },
  { min: 15, label: '+15 min', testID: 'correct-later' },
];

/**
 * Bottom sheet for correcting one History entry. Nothing is saved until the driver has picked a change, seen the
 * preview, given a reason and pressed "Save correction". Withdrawing an entry is a separate, less prominent
 * action with its own confirmation. Either way a new correction event is appended: the original stays in the log.
 */
export function CorrectionSheet({ target, entries, timeZone, nowMs, twoUp, onSubmit, onClose }: Props) {
  const insets = useInsets();
  const [draft, setDraft] = useState<CorrectionDraft | null>(null);
  const [reason, setReason] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(target ? initialDraft(target) : null);
    setReason('');
    setWithdrawing(false);
    setError(null);
  }, [target]);

  if (!target || !draft) return null;
  const startMs = Date.parse(target.at);
  const bounds = shiftBounds(entries, target.seq, nowMs);
  const changed = draftChanged(target, draft);
  const hasReason = reason.trim().length > 0;
  const newMs = startMs + draft.offsetMin * 60_000;

  async function submit(change: CorrectionChange) {
    if (!target) return;
    if (!hasReason) {
      setError('Enter a reason for the correction.');
      return;
    }
    setSaving(true);
    const r = await onSubmit(target.seq, reason.trim(), change);
    setSaving(false);
    if (r.ok) onClose();
    else setError(r.message);
  }

  const save = () => {
    const change: CorrectionChange = { state: draft.state, at: newMs, ...(draft.state === 'rest' && draft.restLocation ? { restLocation: draft.restLocation } : {}) };
    void submit(change);
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close without saving" accessibilityRole="button" />
        <View style={styles.sheet} testID="correction-form" accessibilityViewIsModal>
          {/* Scrolls only when the keyboard leaves too little room; the title stays on screen. */}
          <ScrollView contentContainerStyle={[styles.sheetContent, { paddingBottom: 34 + insets.bottom }]} keyboardShouldPersistTaps="handled" bounces={false}>
          <Text style={common.h2} accessibilityRole="header">
            Correct {STATE_NAME[target.state].toLowerCase()} from {formatLocalTime(timeZone, startMs)}
          </Text>

          {withdrawing ? (
            <View style={{ gap: 10 }} testID="withdraw-confirm">
              <Text style={common.text}>
                Withdraw this {STATE_NAME[target.state].toLowerCase()} entry from {formatLocalTime(timeZone, startMs)}? It stays in the log marked as withdrawn, and no longer counts.
              </Text>
            </View>
          ) : (
            <>
              <Text style={common.muted}>Start time</Text>
              <View style={styles.steps}>
                {STEPS.map((s) => {
                  const next = newMs + s.min * 60_000;
                  return <Button key={s.testID} title={s.label} tone="ghost" testID={s.testID} disabled={next < bounds.minMs || next > bounds.maxMs} onPress={() => setDraft({ ...draft, offsetMin: draft.offsetMin + s.min })} />;
                })}
              </View>
              <Text style={common.muted}>Work or rest</Text>
              <RadioGroup label="Work or rest">
                {(['work', 'rest'] as const).map((st) => (
                  <Chip key={st} label={STATE_NAME[st]} selected={draft.state === st} testID={`correct-state-${st}`} onPress={() => setDraft({ ...draft, state: st, restLocation: st === 'rest' ? (draft.restLocation ?? 'stationary_out_of_vehicle') : null })} />
                ))}
              </RadioGroup>
              {draft.state === 'rest' ? <Text style={common.muted}>Rest place</Text> : null}
              {draft.state === 'rest' ? (
                <RadioGroup label="Rest place">
                  {REST_PLACES.filter((p) => !p.twoUpOnly || twoUp || target.restLocation === p.value).map((p) => (
                    <Chip key={p.value} label={p.label} selected={draft.restLocation === p.value} onPress={() => setDraft({ ...draft, restLocation: p.value })} />
                  ))}
                </RadioGroup>
              ) : null}
              <View style={[styles.preview, changed && styles.previewOn]} testID="correction-preview" accessibilityLiveRegion="polite">
                <Text style={changed ? styles.previewText : common.muted}>{changed ? correctionPreview(target, draft, timeZone) : 'Pick a change above. Nothing is saved yet.'}</Text>
              </View>
            </>
          )}

          <TextInput accessibilityLabel="Reason for correction" placeholder="Reason (required)" placeholderTextColor={colors.muted} style={common.input} value={reason} onChangeText={(t) => { setReason(t); setError(null); }} />
          {(changed || withdrawing) && !hasReason ? <Text style={common.muted}>Enter a reason for the correction.</Text> : null}
          {error ? <Text style={common.error} testID="correction-error">{error}</Text> : null}

          {withdrawing ? (
            <View style={common.row}>
              <Button title="Keep entry" tone="ghost" onPress={() => setWithdrawing(false)} testID="withdraw-cancel" />
              <Button title={saving ? 'Saving…' : 'Withdraw entry'} tone="danger" disabled={!hasReason || saving} onPress={() => void submit({ void: true })} testID="correct-void-confirm" />
            </View>
          ) : (
            <>
              <View style={common.row}>
                <Button title="Cancel" tone="ghost" onPress={onClose} testID="correct-cancel" />
                <Button title={saving ? 'Saving…' : 'Save correction'} disabled={!changed || !hasReason || saving} onPress={save} testID="correct-confirm" />
              </View>
              <Button title="Withdraw this entry…" tone="link" onPress={() => { setWithdrawing(true); setError(null); }} testID="correct-void" />
            </>
          )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)', paddingTop: 56 },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1, borderColor: colors.border, width: '100%', maxWidth: 640, alignSelf: 'center', flexShrink: 1 },
  sheetContent: { padding: 18, paddingBottom: 34, gap: 10 },
  steps: { flexDirection: 'row', gap: 8 },
  preview: { borderRadius: 10, borderWidth: 1, borderColor: colors.border, padding: 12 },
  previewOn: { borderColor: colors.warning, borderWidth: 2 },
  previewText: { color: colors.text, fontSize: 18, fontWeight: '700' },
});
