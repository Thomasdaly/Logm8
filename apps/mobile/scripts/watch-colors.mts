/**
 * Generates targets/watch/Theme.swift from the state colours in src/components/theme.ts, so the watch uses the
 * same work/rest colours as the phone without hand-copied hex. Run from apps/mobile: `node scripts/watch-colors.mts`.
 * __tests__/watchColors.test.ts fails if the Swift file is out of date.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { stateColors } from '../src/components/theme.ts';
import { renderWatchTheme } from '../src/lib/watchTheme.ts';

const out = fileURLToPath(new URL('../targets/watch/Theme.swift', import.meta.url));
writeFileSync(out, renderWatchTheme(stateColors));
console.log(`wrote ${out}`);
