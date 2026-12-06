import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { colors, stateColors } from '../src/components/theme';
import { renderWatchTheme } from '../src/lib/watchTheme';

describe('state colours are defined once and shared with the watch', () => {
  it('targets/watch/Theme.swift is generated from theme.ts (run `pnpm watch-colors` after changing a colour)', () => {
    const swift = readFileSync(join(__dirname, '../targets/watch/Theme.swift'), 'utf8');
    expect(swift).toBe(renderWatchTheme(stateColors));
  });

  it('the phone palette uses the same work and rest values', () => {
    expect(colors.work).toBe(stateColors.work);
    expect(colors.rest).toBe(stateColors.rest);
  });

  it('no other Swift file in the watch app hard-codes a colour', () => {
    for (const f of ['ContentView.swift', 'LogM8WatchApp.swift']) {
      const src = readFileSync(join(__dirname, '../targets/watch', f), 'utf8');
      expect(src).not.toMatch(/Color\(red:|\.orange|\.green\b/);
    }
  });
});
