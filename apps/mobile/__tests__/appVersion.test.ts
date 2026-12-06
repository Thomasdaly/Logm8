import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const app = JSON.parse(readFileSync(join(__dirname, '..', 'app.json'), 'utf8')) as {
  expo: { version: string; icon?: string; ios: { buildNumber?: string; appleTeamId?: string; bundleIdentifier?: string }; android: { versionCode: number; package: string } };
};

test('the iOS build number moves with the Android version code (build:ios refuses a mismatch)', () => {
  expect(app.expo.ios.buildNumber).toBe(String(app.expo.android.versionCode));
});

test('iOS signing settings that build:ios needs are set', () => {
  expect(app.expo.ios.appleTeamId).toMatch(/^[A-Z0-9]{10}$/);
  expect(app.expo.ios.bundleIdentifier).toBe(app.expo.android.package);
  expect(app.expo.version).toMatch(/^\d+\.\d+\.\d+$/);
});

test('the phone and watch apps use the same icon file, and it exists (App Store Connect rejects a watch app without one)', () => {
  const root = join(__dirname, '..');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const watch = require('../targets/watch/expo-target.config.js') as { icon?: string };
  expect(app.expo.icon).toBe('./assets/icon.png');
  expect(watch.icon).toBeDefined();
  expect(join(root, 'targets/watch', watch.icon ?? '')).toBe(join(root, app.expo.icon ?? ''));
  expect(existsSync(join(root, app.expo.icon ?? ''))).toBe(true);
});
