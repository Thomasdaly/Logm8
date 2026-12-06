// Expo config plugin: keeps the Android navigation bar in the phone's own light or dark style when the phone
// switches mode while LogM8 is open (e.g. Samsung's scheduled dark mode at sunset).
// React Native sets the navigation-bar icon colour only when the activity is created, and MainActivity handles
// uiMode changes itself (no restart), so without this the buttons can end up white on white. The app does not
// pick its own bar style: it re-applies the phone's mode and the theme's own background behind the bar.
const { withMainActivity } = require('expo/config-plugins');

const MARKER = '// @logm8/nav-bar-follows-phone-theme';

const IMPORTS = [
  'import android.content.res.Configuration',
  'import android.graphics.drawable.ColorDrawable',
  'import android.view.ContextThemeWrapper',
  'import androidx.core.view.WindowCompat',
];

const METHOD = `
  ${MARKER}
  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    val dark = (newConfig.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
    val themed = ContextThemeWrapper(createConfigurationContext(newConfig), R.style.AppTheme)
    val attrs = themed.obtainStyledAttributes(intArrayOf(android.R.attr.colorBackground))
    val background = attrs.getColor(0, if (dark) android.graphics.Color.BLACK else android.graphics.Color.WHITE)
    attrs.recycle()
    window.setBackgroundDrawable(ColorDrawable(background))
    WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightNavigationBars = !dark
  }
`;

function addNavBarFollowsPhoneTheme(source) {
  if (source.includes(MARKER)) return source;
  if (!/class MainActivity\s*:\s*ReactActivity\(\)\s*\{/.test(source) || /fun onConfigurationChanged\(/.test(source)) {
    throw new Error('withNavBarFollowsPhoneTheme: MainActivity.kt no longer matches the expected Expo template.');
  }
  const missing = IMPORTS.filter((line) => !source.includes(line));
  const withImports = source.replace(/^(package [^\n]+\n)/, `$1\n${missing.join('\n')}\n`);
  const end = withImports.lastIndexOf('}');
  return `${withImports.slice(0, end)}${METHOD}}\n`;
}

module.exports = function withNavBarFollowsPhoneTheme(config) {
  return withMainActivity(config, (mod) => {
    if (mod.modResults.language !== 'kt') throw new Error('withNavBarFollowsPhoneTheme: expected a Kotlin MainActivity.');
    mod.modResults.contents = addNavBarFollowsPhoneTheme(mod.modResults.contents);
    return mod;
  });
};

module.exports.addNavBarFollowsPhoneTheme = addNavBarFollowsPhoneTheme;
