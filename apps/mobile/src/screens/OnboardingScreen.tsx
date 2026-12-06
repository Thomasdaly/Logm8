import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Switch, Text, TextInput, View } from 'react-native';
import { colors, common } from '../components/theme';
import { AccountNotice, Button, Chip, Disclaimer, Field, RadioGroup, ScreenScroll } from '../components/ui';
import { AfmHoursEditor } from '../components/AfmHoursEditor';
import { type AfmDraft, draftToHours, emptyDraft } from '../lib/afmForm';
import { AFM_NOTE, BFM_NOTE, LOCATION_RATIONALE } from '../lib/copy';
import { BASE_OPTIONS, UNSUPPORTED_BASES, validateProfileInput } from '../lib/profile';
import type { BaseState, SchemeFamilyChoice } from '../lib/types';
import { localDateKey } from '../lib/tz';
import { useController, useSnapshot } from '../state/AppProvider';
import { usePilotAccount } from '../state/PilotAccess';

export function OnboardingScreen() {
  const controller = useController();
  const snap = useSnapshot();
  const pilot = usePilotAccount();
  const router = useRouter();
  const [acknowledged, setAcknowledged] = useState(false);
  const [family, setFamily] = useState<SchemeFamilyChoice>('standard');
  const [twoUp, setTwoUp] = useState(false);
  const [baseName, setBaseName] = useState('');
  const [baseState, setBaseState] = useState<BaseState | null>(null);
  const [rego, setRego] = useState('');
  const [wwd, setWwd] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [afmDraft, setAfmDraft] = useState<AfmDraft>(emptyDraft);
  const [afmErrors, setAfmErrors] = useState<string[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);

  async function submit() {
    const tz = BASE_OPTIONS.find((o) => o.state === baseState)?.timeZone ?? 'Australia/Brisbane';
    const afm = family === 'afm' ? draftToHours(afmDraft, twoUp, localDateKey(tz, snap.nowMs)) : null;
    const v = validateProfileInput({ schemeFamily: family, twoUp, baseName, baseState, rego, wwdNumber: wwd, afmHours: afm?.ok ? afm.hours : null });
    const afmProblems = afm && !afm.ok ? afm.errors : !v.ok && v.errors.afmHours ? [v.errors.afmHours] : [];
    setAfmErrors(afmProblems);
    if (!v.ok || afmProblems.length > 0) {
      setErrors(v.ok ? {} : (v.errors as Record<string, string>));
      return;
    }
    setErrors({});
    const r = await controller.saveProfile(v.profile);
    if (!r.ok) setSubmitError(r.message);
    else router.replace('/');
  }

  return (
    <ScreenScroll keyboardShouldPersistTaps="handled" testID="onboarding">
      {pilot ? <AccountNotice account={pilot} /> : null}
      <Disclaimer />
      {acknowledged ? (
        <Text style={common.muted} testID="acknowledged">
          ✓ You have read the notice above.
        </Text>
      ) : (
        <Button title="I understand" onPress={() => setAcknowledged(true)} fullWidth testID="acknowledge" />
      )}

      {acknowledged ? (
        <>
          <Text style={common.h2} accessibilityRole="header">Your hours option</Text>
          <RadioGroup label="Your hours option">
            <Chip label="Standard Hours" selected={family === 'standard'} onPress={() => setFamily('standard')} />
            <Chip label="BFM (transitional)" selected={family === 'bfm'} onPress={() => setFamily('bfm')} />
            <Chip label="AFM (transitional)" selected={family === 'afm'} onPress={() => setFamily('afm')} />
          </RadioGroup>
          {family === 'bfm' ? <Text style={common.muted}>{BFM_NOTE}</Text> : null}
          {family === 'afm' ? <Text style={common.muted}>{AFM_NOTE}</Text> : null}

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={common.text}>Two-up driving</Text>
            <Switch accessibilityLabel="Two-up driving" value={twoUp} onValueChange={setTwoUp} />
          </View>

          {family === 'afm' ? <AfmHoursEditor draft={afmDraft} onChange={setAfmDraft} errors={afmErrors} /> : null}

          <Text style={common.h2}>Your base</Text>
          <Field label="Base (town or depot)" error={errors.baseName}>
            <TextInput accessibilityLabel="Base" placeholder="e.g. Toowoomba" placeholderTextColor={colors.muted} style={common.input} value={baseName} onChangeText={setBaseName} />
          </Field>
          <Field label="State of your base (sets your time zone)" error={errors.baseState}>
            <RadioGroup label="State of your base">
              {BASE_OPTIONS.map((o) => (
                <Chip key={o.state} label={o.state} selected={baseState === o.state} onPress={() => setBaseState(o.state)} />
              ))}
            </RadioGroup>
          </Field>
          <Text style={common.muted}>{UNSUPPORTED_BASES.join(' and ')} are not supported in this version.</Text>
          {baseState ? <Text style={common.muted}>Time zone: {BASE_OPTIONS.find((o) => o.state === baseState)?.timeZone}. All your hours are counted in base time, wherever you drive.</Text> : null}

          <Text style={common.h2}>Vehicle and diary</Text>
          <Field label="Registration" error={errors.rego}>
            <TextInput accessibilityLabel="Registration" autoCapitalize="characters" placeholder="ABC123" placeholderTextColor={colors.muted} style={common.input} value={rego} onChangeText={setRego} />
          </Field>
          <Field label="Written Work Diary number" error={errors.wwdNumber}>
            <TextInput accessibilityLabel="Written Work Diary number" placeholder="Number printed on your diary" placeholderTextColor={colors.muted} style={common.input} value={wwd} onChangeText={setWwd} />
          </Field>
          <Text style={common.muted}>Recording mode: Written Work Diary (time is counted in 15 minute blocks).</Text>

          <View style={common.card}>
            <Text style={common.h2}>Location</Text>
            <Text style={common.muted}>{LOCATION_RATIONALE}</Text>
            <Button title={snap.locationStatus === 'unknown' ? 'Allow location' : `Location: ${snap.locationStatus.replace('_', ' ')}`} tone="ghost" onPress={() => void controller.enableLocation()} testID="enable-location" />
          </View>

          {submitError ? <Text style={common.error}>{submitError}</Text> : null}
          <Button title="Save and start" onPress={() => void submit()} testID="save-profile" />
        </>
      ) : (
        <Text style={common.muted}>Please read the notice above to continue.</Text>
      )}
    </ScreenScroll>
  );
}
