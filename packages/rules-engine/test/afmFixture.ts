import { buildAfmScheme } from '../src/index.js';
import type { AfmHours, SchemeDefinition } from '../src/index.js';

/**
 * Table 1 of a real AFM Certificate of Accreditation (effective 3 Aug 2026), supplied 2026-12-06; see
 * docs/RULES_SOURCES.md "AFM". AFM hours are operator-specific: this is one operator's table, used as a fixture.
 */
export const CERT: AfmHours = {
  arrangement: 'solo',
  enteredOn: '2026-12-06',
  rows: [
    { period: 315, maxWork: 300, minRest: 15 },
    {
      period: 1440,
      maxWork: 930,
      minRest: 510,
      continuousStationary: { minutes: 420, count: 1 },
      normalLimit: { minutes: 840, maxTimes: 3, inPeriod: 10080, notOnConsecutiveDays: true },
      relevantMajorRest: 420,
    },
    { period: 20160, maxWork: 10080, minRest: 10080, continuousStationary: { minutes: 1440, count: 2 }, nightRestBreaks: 4, relevantMajorRest: 1440 },
    { period: 40320, maxWork: 17280, minRest: 23040, continuousStationary: { minutes: 1440, count: 4 }, nightRestBreaks: 8, relevantMajorRest: 1440 },
  ],
};

/** The fixture certificate's hours as a scheme. */
export function afmCertScheme(): SchemeDefinition {
  const r = buildAfmScheme(CERT);
  if (!r.ok) throw new Error(r.errors.join('; '));
  return r.scheme;
}
