import { BFM_SOLO, BFM_TWO_UP, STANDARD_SOLO, STANDARD_TWO_UP, buildAfmScheme, type AfmHours, type SchemeDefinition } from '@logm8/rules-engine';
import type { BaseState, Profile, SchemeFamilyChoice } from './types';

export interface BaseOption {
  state: BaseState;
  label: string;
  timeZone: string;
}

/** Supported HVNL jurisdictions and the IANA zone of their base. WA and NT are out of scope for v1. */
export const BASE_OPTIONS: readonly BaseOption[] = [
  { state: 'QLD', label: 'Queensland', timeZone: 'Australia/Brisbane' },
  { state: 'NSW', label: 'New South Wales', timeZone: 'Australia/Sydney' },
  { state: 'VIC', label: 'Victoria', timeZone: 'Australia/Melbourne' },
  { state: 'SA', label: 'South Australia', timeZone: 'Australia/Adelaide' },
  { state: 'TAS', label: 'Tasmania', timeZone: 'Australia/Hobart' },
  { state: 'ACT', label: 'ACT', timeZone: 'Australia/Sydney' },
];

export const UNSUPPORTED_BASES: readonly string[] = ['Western Australia', 'Northern Territory'];

export type SchemeChoice = Pick<Profile, 'schemeFamily' | 'twoUp' | 'afmHours'>;

/**
 * The scheme for a profile. Returns null only for AFM hours that are missing or do not build (never a fallback to
 * another option: checking against the wrong hours would be worse than not checking).
 */
export function schemeFor(p: SchemeChoice): SchemeDefinition | null {
  if (p.schemeFamily === 'standard') return p.twoUp ? STANDARD_TWO_UP : STANDARD_SOLO;
  if (p.schemeFamily === 'bfm') return p.twoUp ? BFM_TWO_UP : BFM_SOLO;
  if (!p.afmHours) return null;
  const r = buildAfmScheme(withArrangement(p.afmHours, p.twoUp));
  return r.ok ? r.scheme : null;
}

/** AFM hours follow the profile's two-up switch. */
export function withArrangement(h: AfmHours, twoUp: boolean): AfmHours {
  return { ...h, arrangement: twoUp ? 'two_up' : 'solo' };
}

export interface ProfileInput {
  schemeFamily: SchemeFamilyChoice;
  twoUp: boolean;
  afmHours?: AfmHours | null;
  baseName: string;
  baseState: BaseState | null;
  rego: string;
  wwdNumber: string;
}

type ProfileField = 'baseName' | 'baseState' | 'rego' | 'wwdNumber' | 'afmHours';
export type ProfileValidation = { ok: true; profile: Profile } | { ok: false; errors: Partial<Record<ProfileField, string>> };

export function validateProfileInput(input: ProfileInput): ProfileValidation {
  const errors: Partial<Record<ProfileField, string>> = {};
  const baseName = input.baseName.trim();
  const rego = input.rego.trim().toUpperCase();
  const wwdNumber = input.wwdNumber.trim();
  if (baseName.length === 0) errors.baseName = 'Enter your base (town or depot).';
  const opt = BASE_OPTIONS.find((o) => o.state === input.baseState);
  if (!opt) errors.baseState = 'Choose the state your base is in.';
  if (rego.length === 0) errors.rego = 'Enter the vehicle registration.';
  else if (!/^[A-Z0-9 -]{1,10}$/.test(rego)) errors.rego = 'Registration can only contain letters, numbers, spaces and dashes.';
  if (wwdNumber.length === 0) errors.wwdNumber = 'Enter your Written Work Diary number.';
  let afmHours: AfmHours | undefined;
  if (input.schemeFamily === 'afm') {
    if (!input.afmHours) errors.afmHours = "Enter the hours from your operator's AFM certificate.";
    else {
      afmHours = withArrangement(input.afmHours, input.twoUp);
      const built = buildAfmScheme(afmHours);
      if (!built.ok) errors.afmHours = built.errors.join(' ');
    }
  }
  if (Object.keys(errors).length > 0 || !opt) return { ok: false, errors };
  return {
    ok: true,
    profile: { schemeFamily: input.schemeFamily, twoUp: input.twoUp, ...(afmHours ? { afmHours } : {}), baseName, baseState: opt.state, baseTimeZone: opt.timeZone, rego, wwdNumber, recordingMode: 'written' },
  };
}
