const { addNavBarFollowsPhoneTheme } = require('../plugins/withNavBarFollowsPhoneTheme.cjs') as { addNavBarFollowsPhoneTheme: (source: string) => string };

// Shape of the MainActivity.kt that `expo prebuild` generates (Expo SDK 58).
const TEMPLATE = `package com.thomasdaly.logm8

import android.os.Build
import android.os.Bundle

import com.facebook.react.ReactActivity

class MainActivity : ReactActivity() {
  override fun getMainComponentName(): String = "main"
}
`;

test('the navigation bar follows the phone when it switches light/dark while LogM8 is open', () => {
  const out = addNavBarFollowsPhoneTheme(TEMPLATE);
  expect(out).toContain('override fun onConfigurationChanged(newConfig: Configuration)');
  expect(out).toContain('super.onConfigurationChanged(newConfig)');
  // Dark buttons in light mode, light buttons in dark mode: the phone's own style, never a fixed app style.
  expect(out).toContain('isAppearanceLightNavigationBars = !dark');
  expect(out).toContain('import androidx.core.view.WindowCompat');
  expect(out.trimEnd().endsWith('}')).toBe(true);
});

test('the transform is idempotent across repeated prebuilds', () => {
  const once = addNavBarFollowsPhoneTheme(TEMPLATE);
  expect(addNavBarFollowsPhoneTheme(once)).toBe(once);
});

test('an unexpected MainActivity fails the build instead of silently skipping', () => {
  expect(() => addNavBarFollowsPhoneTheme('class Other {}')).toThrow(/expected Expo template/);
});
