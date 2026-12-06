import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { AfmHours } from '@logm8/rules-engine';
import { mockRouter } from '../jest.setup';
import { type AfmDraft, draftToHours, emptyRow, hoursToDraft, parseCertDate, parseHours } from '../src/lib/afmForm';
import { buildContext, historyDaysFor, limitLabel, tierContexts } from '../src/lib/engine';
import { schemeFor, validateProfileInput } from '../src/lib/profile';
import type { Profile } from '../src/lib/types';
import { OnboardingScreen } from '../src/screens/OnboardingScreen';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import { PROFILE } from './helpers/testDb';
import { renderWithHarness } from './helpers/render';

/** Table 1 of the sample AFM certificate (see docs/RULES_SOURCES.md "AFM"), typed as a driver would. */
const CERT_DRAFT: AfmDraft = {
  accreditationNumber: 'NHVAS00000',
  expires: '06/12/2027',
  rows: [
    { ...emptyRow(), period: '5 hours 15 minutes', maxWork: '5', minRest: '15 min' },
    {
      ...emptyRow(),
      period: '24',
      maxWork: '15:30',
      minRest: '8:30',
      continuousHours: '7',
      majorRestHours: '7',
      normalLimit: true,
      normalHours: '14',
      normalTimes: '3',
      normalDays: '7',
      normalNotConsecutive: true,
    },
    { ...emptyRow(), period: '14', periodUnit: 'days', maxWork: '168', minRest: '168', continuousHours: '24', continuousCount: '2', nightRestBreaks: '4', majorRestHours: '24' },
    { ...emptyRow(), period: '28', periodUnit: 'days', maxWork: '288', minRest: '384', continuousHours: '24', continuousCount: '4', nightRestBreaks: '8', majorRestHours: '24' },
  ],
};

const CERT_HOURS: AfmHours = {
  arrangement: 'solo',
  enteredOn: '2026-12-06',
  accreditationNumber: 'NHVAS00000',
  expires: '2027-12-06',
  rows: [
    { period: 315, maxWork: 300, minRest: 15 },
    { period: 1440, maxWork: 930, minRest: 510, continuousStationary: { minutes: 420, count: 1 }, relevantMajorRest: 420, normalLimit: { minutes: 840, maxTimes: 3, inPeriod: 10080, notOnConsecutiveDays: true } },
    { period: 20160, maxWork: 10080, minRest: 10080, continuousStationary: { minutes: 1440, count: 2 }, nightRestBreaks: 4, relevantMajorRest: 1440 },
    { period: 40320, maxWork: 17280, minRest: 23040, continuousStationary: { minutes: 1440, count: 4 }, nightRestBreaks: 8, relevantMajorRest: 1440 },
  ],
};

const AFM_PROFILE: Profile = { ...PROFILE, schemeFamily: 'afm', afmHours: CERT_HOURS };

describe('AFM hours form (pure)', () => {
  it('reads hours the way they are printed or typed', () => {
    expect(parseHours('15:30')).toBe(930);
    expect(parseHours('15.5')).toBe(930);
    expect(parseHours('15 hours 30 minutes')).toBe(930);
    expect(parseHours('5 h 15 min')).toBe(315);
    expect(parseHours('15 minutes')).toBe(15);
    expect(parseHours('8:30')).toBe(510);
    expect(parseHours('168')).toBe(10080);
    expect(parseHours('')).toBeNull();
    expect(parseHours('7:75')).toBeNull();
    expect(parseHours('abc')).toBeNull();
    expect(parseCertDate('06/12/2027')).toBe('2027-12-06');
    expect(parseCertDate('31/02/2027')).toBeNull();
  });

  it('turns the certificate rows into AFM hours, and back', () => {
    const r = draftToHours(CERT_DRAFT, false, '2026-12-06');
    expect(r).toEqual({ ok: true, hours: CERT_HOURS });
    const again = draftToHours(hoursToDraft(CERT_HOURS), false, '2026-12-06');
    expect(again).toEqual({ ok: true, hours: CERT_HOURS });
  });

  it('reports field problems by row', () => {
    const r = draftToHours({ accreditationNumber: '', expires: '2027', rows: [{ ...emptyRow(), period: '24', maxWork: 'lots' }, emptyRow()] }, false, '2026-12-06');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toContain('Row 1: "lots" is not a time for maximum work. Use hours and minutes, e.g. 15:30.');
      expect(r.errors.some((e) => e.startsWith('Row 2: enter the period'))).toBe(true);
      expect(r.errors).toContain('Enter the expiry date as DD/MM/YYYY.');
    }
  });

  it('a profile on AFM needs valid AFM hours; the engine checks they add up', () => {
    const base = { schemeFamily: 'afm' as const, twoUp: false, baseName: 'Brisbane', baseState: 'QLD' as const, rego: 'ABC123', wwdNumber: '1' };
    const missing = validateProfileInput(base);
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.errors.afmHours).toMatch(/AFM certificate/);
    const bad = validateProfileInput({ ...base, afmHours: { ...CERT_HOURS, rows: [{ period: 1440, maxWork: 960, minRest: 510 }] } });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors.afmHours).toMatch(/more than 24 h/);
    const good = validateProfileInput({ ...base, afmHours: CERT_HOURS });
    expect(good.ok && good.profile.afmHours?.arrangement).toBe('solo');
    const twoUp = validateProfileInput({ ...base, twoUp: true, afmHours: CERT_HOURS });
    expect(twoUp.ok && twoUp.profile.afmHours?.arrangement).toBe('two_up');
  });
});

describe('AFM in the engine adapters', () => {
  it('schemeFor builds the AFM scheme, and never falls back to another option without hours', () => {
    expect(schemeFor(AFM_PROFILE)?.id).toBe('afm-solo');
    expect(schemeFor({ schemeFamily: 'afm', twoUp: true, afmHours: CERT_HOURS })?.id).toBe('afm-two-up');
    expect(schemeFor({ schemeFamily: 'afm', twoUp: false })).toBeNull();
    expect(buildContext([{ seq: 1, at: '2026-11-01T00:00:00.000Z', profile: { ...PROFILE, schemeFamily: 'afm' } }])).toBeNull();
  });

  it('re-entered AFM hours are not a change of option: the latest hours apply', () => {
    const corrected: Profile = { ...AFM_PROFILE, afmHours: { ...CERT_HOURS, rows: CERT_HOURS.rows.map((r) => (r.period === 1440 ? { ...r, maxWork: 900 } : r)) } };
    const ctx = buildContext([
      { seq: 1, at: '2026-11-01T00:00:00.000Z', profile: AFM_PROFILE },
      { seq: 2, at: '2026-11-05T00:00:00.000Z', profile: corrected },
    ])!;
    expect(ctx.schemeChanges).toBeUndefined();
    expect(ctx.scheme.rules.find((r) => r.period === 1440)?.maxWork?.minutes).toBe(900);

    const switched = buildContext([
      { seq: 1, at: '2026-11-01T00:00:00.000Z', profile: PROFILE },
      { seq: 2, at: '2026-11-05T00:00:00.000Z', profile: AFM_PROFILE },
      { seq: 3, at: '2026-11-06T00:00:00.000Z', profile: corrected },
    ])!;
    expect(switched.scheme.id).toBe('standard-solo');
    expect(switched.schemeChanges).toHaveLength(1);
    expect(switched.schemeChanges?.[0]?.at).toBe('2026-11-05T00:00:00.000Z');
    expect(switched.schemeChanges?.[0]?.scheme.rules.find((r) => r.period === 1440)?.maxWork?.minutes).toBe(900);
  });

  it('keeps enough history for the 28 day period and the 7 day normal-limit look-back', () => {
    const ctx = buildContext([{ seq: 1, at: '2026-11-01T00:00:00.000Z', profile: AFM_PROFILE }])!;
    expect(historyDaysFor(ctx, 17)).toBe(31);
    const tiers = tierContexts(ctx);
    expect(tiers.fast.scheme.rules.map((r) => r.period)).toEqual([315, 1440]);
    expect(historyDaysFor(tiers.fast, 6)).toBe(11);
    expect(historyDaysFor(buildContext([{ seq: 1, at: '2026-11-01T00:00:00.000Z', profile: PROFILE }])!, 17)).toBe(17);
  });

  it('names the normal operating limit in the countdown label', () => {
    const ctx = buildContext([{ seq: 1, at: '2026-11-01T00:00:00.000Z', profile: AFM_PROFILE }])!;
    expect(limitLabel(ctx, { schemeId: 'afm-solo', ruleId: 'afm-1440m', kind: 'normal_limit', requirementId: 'normal-limit-times', period: 1440, minutesUntilBreach: 1 })).toBe(
      'Normal limit: 14 h work in 24 h (already over it 3 times in 7 days).',
    );
    expect(limitLabel(ctx, { schemeId: 'afm-solo', ruleId: 'afm-1440m', kind: 'normal_limit', requirementId: 'normal-limit-consecutive', period: 1440, minutesUntilBreach: 1 })).toBe(
      'Normal limit: 14 h work in 24 h (you went over it on the day before).',
    );
  });
});

describe('AFM in onboarding and settings', () => {
  it('onboarding: choosing AFM asks for the certificate hours and saves them in the profile', async () => {
    const h = await renderWithHarness(<OnboardingScreen />, { profile: null });
    await fireEvent.press(screen.getByText('I understand'));
    await fireEvent.press(screen.getByText('AFM (transitional)'));
    expect(screen.getByText(/operator's AFM accreditation that has not expired/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Row 1 period'), '24');
    await fireEvent.changeText(screen.getByLabelText('Row 1 maximum work'), '15:30');
    await fireEvent.changeText(screen.getByLabelText('Row 1 minimum rest'), '8:30');
    await fireEvent.changeText(screen.getByLabelText('Row 1 continuous stationary rest'), '7');
    await fireEvent.changeText(screen.getByLabelText('Row 1 relevant major rest break'), '7');
    await fireEvent(screen.getByLabelText('Row 1 normal operating limit'), 'valueChange', true);
    await fireEvent.changeText(screen.getByLabelText('Row 1 normal limit hours'), '14');
    await fireEvent.changeText(screen.getByLabelText('Row 1 normal limit times'), '3');
    await fireEvent.changeText(screen.getByLabelText('Base'), 'Brisbane');
    await fireEvent.press(screen.getByLabelText('QLD'));
    await fireEvent.changeText(screen.getByLabelText('Registration'), 'ABC123');
    await fireEvent.changeText(screen.getByLabelText('Written Work Diary number'), '1');
    await fireEvent.press(screen.getByTestId('save-profile'));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/'));
    const p = h.controller.getSnapshot().profile;
    expect(p?.schemeFamily).toBe('afm');
    expect(p?.afmHours?.rows).toEqual([
      { period: 1440, maxWork: 930, minRest: 510, continuousStationary: { minutes: 420, count: 1 }, relevantMajorRest: 420, normalLimit: { minutes: 840, maxTimes: 3, inPeriod: 10080, notOnConsecutiveDays: true } },
    ]);
  });

  it('onboarding: AFM hours that do not add up are shown and nothing is saved', async () => {
    const h = await renderWithHarness(<OnboardingScreen />, { profile: null });
    await fireEvent.press(screen.getByText('I understand'));
    await fireEvent.press(screen.getByText('AFM (transitional)'));
    await fireEvent.changeText(screen.getByLabelText('Row 1 period'), '24');
    await fireEvent.changeText(screen.getByLabelText('Row 1 maximum work'), '16');
    await fireEvent.changeText(screen.getByLabelText('Row 1 minimum rest'), '8:30');
    await fireEvent.changeText(screen.getByLabelText('Base'), 'Brisbane');
    await fireEvent.press(screen.getByLabelText('QLD'));
    await fireEvent.changeText(screen.getByLabelText('Registration'), 'ABC123');
    await fireEvent.changeText(screen.getByLabelText('Written Work Diary number'), '1');
    await fireEvent.press(screen.getByTestId('save-profile'));
    expect(screen.getByText(/16 h work plus 8 h 30 min rest is more than 24 h/)).toBeTruthy();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(await h.store.list()).toHaveLength(0);
  });

  it('settings: an AFM driver can correct their hours; it is saved as a new profile entry', async () => {
    const h = await renderWithHarness(<SettingsScreen />, { profile: AFM_PROFILE });
    expect(screen.getByTestId('afm-summary').props.children.join('')).toMatch(/24 h: work ≤ 15 h 30 min, rest ≥ 8 h 30 min/);
    expect(screen.getByTestId('save-scheme').props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByLabelText('Row 2 maximum work'), '15');
    expect(screen.getByText('Save AFM hours')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('save-scheme'));
    await waitFor(() => expect(screen.getByText('AFM hours saved.')).toBeTruthy());
    const profiles = (await h.store.list()).filter((e) => e.type === 'profile');
    expect(profiles).toHaveLength(2);
    expect(h.controller.getSnapshot().profile?.afmHours?.rows.find((r) => r.period === 1440)?.maxWork).toBe(900);
  });

  it('settings: switching from AFM to Standard Hours drops the AFM hours from the new profile', async () => {
    const h = await renderWithHarness(<SettingsScreen />, { profile: AFM_PROFILE });
    await fireEvent.press(screen.getByText('Standard Hours'));
    await fireEvent.press(screen.getByTestId('save-scheme'));
    await waitFor(() => expect(h.controller.getSnapshot().profile?.schemeFamily).toBe('standard'));
    expect(h.controller.getSnapshot().profile?.afmHours).toBeUndefined();
  });
});
