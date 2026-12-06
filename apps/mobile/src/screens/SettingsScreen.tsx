import { useEffect, useState } from 'react';
import { Platform, Share, Switch, Text, View } from 'react-native';
import { getNativeBilling } from '../../modules/logm8-billing/src';
import { runEvaluate } from '../lib/engine';
import { buildContext } from '../lib/engine';
import { common } from '../components/theme';
import { AccountNotice, Button, Chip, Disclaimer, RadioGroup, ScreenScroll } from '../components/ui';
import { AfmHoursEditor } from '../components/AfmHoursEditor';
import { type AfmDraft, draftToHours, emptyDraft, hoursToDraft, summariseHours } from '../lib/afmForm';
import { AFM_NOTE, BFM_NOTE } from '../lib/copy';
import type { Profile, SchemeFamilyChoice, VerifyResult } from '../lib/types';
import { validateProfileInput } from '../lib/profile';
import { formatLocalDateTime, localDateKey } from '../lib/tz';
import { useController, useSnapshot } from '../state/AppProvider';
import { useBiometricLock, usePilotAccount } from '../state/PilotAccess';
import { RevenueCatTestPanel } from '../components/RevenueCatTestPanel';

const testStoreKey = __DEV__ ? Platform.select({
  ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_TEST_KEY,
  android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_TEST_KEY,
}) : undefined;
const billing = testStoreKey?.startsWith('test_') ? getNativeBilling() : null;

export function SettingsScreen() {
  const controller = useController();
  const snap = useSnapshot();
  const pilot = usePilotAccount();
  const biometricLock = useBiometricLock();
  const p = snap.profile;
  const [family, setFamily] = useState<SchemeFamilyChoice>(p?.schemeFamily ?? 'standard');
  const [twoUp, setTwoUp] = useState(p?.twoUp ?? false);
  const savedDraft = p?.afmHours ? hoursToDraft(p.afmHours) : emptyDraft();
  const [afmDraft, setAfmDraft] = useState<AfmDraft>(savedDraft);
  const [afmErrors, setAfmErrors] = useState<string[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [integrity, setIntegrity] = useState<VerifyResult | null>(null);

  useEffect(() => {
    void controller.refreshWatchStatus();
  }, [controller]);

  if (!p) return null;
  const afmEdited = family === 'afm' && JSON.stringify(afmDraft) !== JSON.stringify(savedDraft);
  const changed = family !== p.schemeFamily || twoUp !== p.twoUp || afmEdited;

  async function saveScheme() {
    if (!p) return;
    let next: Profile = { ...p, schemeFamily: family, twoUp };
    delete next.afmHours;
    if (family === 'afm') {
      const d = draftToHours(afmDraft, twoUp, localDateKey(p.baseTimeZone, snap.nowMs));
      if (!d.ok) return setAfmErrors(d.errors);
      const v = validateProfileInput({ ...next, baseState: p.baseState, afmHours: d.hours });
      if (!v.ok) return setAfmErrors(v.errors.afmHours ? [v.errors.afmHours] : Object.values(v.errors));
      next = v.profile;
    }
    setAfmErrors([]);
    const optionChanged = family !== p.schemeFamily || twoUp !== p.twoUp;
    const r = await controller.saveProfile(next);
    setStatus(r.ok ? (optionChanged ? 'Hours option changed. Check the 48 hour rule below.' : 'AFM hours saved.') : r.message);
  }

  async function exportLog() {
    const all = snap.events;
    const ctx = buildContext(snap.profiles);
    const nowIso = new Date(snap.nowMs).toISOString();
    const evaluation = ctx ? runEvaluate(snap.entries, ctx, nowIso) : null;
    const verify = await controller.verifyIntegrity();
    const json = JSON.stringify({ exportedAt: nowIso, integrity: verify, rulesetVersion: evaluation?.status.rulesetVersion ?? null, evaluation, events: all }, null, 2);
    await Share.share({ message: json, title: 'LogM8 export' });
  }

  return (
    <ScreenScroll testID="settings">
      {pilot ? <AccountNotice account={pilot} /> : null}
      {biometricLock ? (
        <View style={common.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={common.text}>Unlock with fingerprint or face</Text>
            <Switch accessibilityLabel="Unlock with fingerprint or face" value={biometricLock.enabled} onValueChange={(next) => void biometricLock.setEnabled(next)} />
          </View>
          <Text style={common.muted}>Asked when LogM8 opens. Your phone PIN also works. LogM8 does not lock again while it is already open.</Text>
        </View>
      ) : null}
      <Disclaimer />
      {billing && testStoreKey ? <RevenueCatTestPanel billing={billing} apiKey={testStoreKey} accountId={pilot?.id ?? null} /> : null}

      <View style={common.card}>
        <Text style={common.h2}>Your details</Text>
        <Text style={common.text}>Base: {p.baseName}, {p.baseState} ({p.baseTimeZone})</Text>
        <Text style={common.text}>Registration: {p.rego}</Text>
        <Text style={common.text}>Written Work Diary: {p.wwdNumber}</Text>
        <Text style={common.muted}>Recording mode: Written Work Diary</Text>
      </View>

      <View style={common.card}>
        <Text style={common.h2}>Hours option</Text>
        <RadioGroup label="Hours option">
          <Chip label="Standard Hours" selected={family === 'standard'} onPress={() => setFamily('standard')} />
          <Chip label="BFM (transitional)" selected={family === 'bfm'} onPress={() => setFamily('bfm')} />
          <Chip label="AFM (transitional)" selected={family === 'afm'} onPress={() => setFamily('afm')} />
        </RadioGroup>
        {family === 'bfm' ? <Text style={common.muted}>{BFM_NOTE}</Text> : null}
        {family === 'afm' ? <Text style={common.muted}>{AFM_NOTE}</Text> : null}
        {p.schemeFamily === 'afm' && p.afmHours ? (
          <Text style={common.muted} testID="afm-summary">
            Saved AFM hours{p.afmHours.accreditationNumber ? ` (${p.afmHours.accreditationNumber})` : ''}: {summariseHours(p.afmHours)}
            {p.afmHours.expires ? `. Accreditation expires ${p.afmHours.expires}.` : ''}
          </Text>
        ) : null}
        {family === 'afm' ? <AfmHoursEditor draft={afmDraft} onChange={setAfmDraft} errors={afmErrors} /> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={common.text}>Two-up driving</Text>
          <Switch accessibilityLabel="Two-up driving" value={twoUp} onValueChange={setTwoUp} />
        </View>
        <Text style={common.muted}>You can only drive under one hours option at a time. To switch, you must either already comply with the new option's limits or take a rest of at least 48 continuous hours. The app checks this and flags it.</Text>
        <Button title={afmEdited && family === p.schemeFamily && twoUp === p.twoUp ? 'Save AFM hours' : 'Change hours option'} onPress={() => void saveScheme()} disabled={!changed} testID="save-scheme" />
        {status ? <Text style={common.muted}>{status}</Text> : null}
      </View>

      <View style={common.card}>
        <Text style={common.h2}>Location</Text>
        <Text style={common.text} testID="location-status">
          {snap.locationStatus === 'granted' ? 'Allowed, including in the background' : snap.locationStatus === 'foreground_only' ? 'Allowed while the app is open only. Warnings by voice need background access to work with the screen off.' : snap.locationStatus === 'denied' ? 'Off. You can still log work and rest by hand.' : 'Not asked yet'}
        </Text>
        <Button title="Allow location" tone="ghost" onPress={() => void controller.enableLocation()} testID="settings-enable-location" />
      </View>

      {snap.watch ? (
        <View style={common.card} testID="watch-section">
          <Text style={common.h2} accessibilityRole="header">
            Apple Watch
          </Text>
          <Text style={common.text} testID="watch-status">
            {!snap.watch.paired ? 'No Apple Watch paired with this iPhone.' : !snap.watch.installed ? 'LogM8 is not installed on your Apple Watch.' : snap.watch.reachable ? 'Connected: watch presses are recorded on this phone.' : 'Not reachable right now. Watch presses will ask you to use the phone.'}
          </Text>
          <Text style={common.muted} testID="watch-last-sync">
            Last sync: {snap.watch.lastSyncMs ? formatLocalDateTime(p.baseTimeZone, snap.watch.lastSyncMs) : 'never'}
          </Text>
          <Button title="Check watch again" tone="ghost" onPress={() => void controller.refreshWatchStatus()} testID="watch-refresh" />
        </View>
      ) : null}

      <View style={common.card}>
        <Text style={common.h2}>Records</Text>
        <Text style={common.muted}>Every entry is kept in a tamper-evident log on this phone. Entries are never edited or deleted; a correction is added as a new entry with a reason.</Text>
        <Button title="Check log integrity" tone="ghost" onPress={() => void controller.verifyIntegrity().then(setIntegrity)} testID="verify-integrity" />
        {integrity ? (
          <Text style={integrity.ok ? common.text : common.error} testID="integrity-result">
            {integrity.ok ? `Log intact (${integrity.count} entries).` : `Log problem at entry #${integrity.brokenAtSeq}: ${integrity.reason}`}
          </Text>
        ) : null}
        <Button title="Export log (JSON)" tone="ghost" onPress={() => void exportLog()} testID="export-log" />
      </View>
    </ScreenScroll>
  );
}
