const { addReleaseSigning } = require('../plugins/withReleaseSigning.cjs') as { addReleaseSigning: (gradle: string) => string };

// Shape of the app/build.gradle that `expo prebuild` generates (Expo SDK 58).
const TEMPLATE = `    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug
            minifyEnabled enableMinifyInReleaseBuilds
        }
    }`;

test('release builds use the LogM8 upload key when its properties are set', () => {
  const out = addReleaseSigning(TEMPLATE);
  expect(out).toContain("storeFile file(findProperty('LOGM8_UPLOAD_STORE_FILE'))");
  expect(out).toContain('signingConfig signingConfigs.release');
  // Debug builds keep the debug key.
  expect(out).toMatch(/debug \{\s*signingConfig signingConfigs\.debug\s*\}/);
});

test('the transform is idempotent across repeated prebuilds', () => {
  const once = addReleaseSigning(TEMPLATE);
  expect(addReleaseSigning(once)).toBe(once);
});

test('an unexpected build.gradle fails loudly instead of shipping debug-signed', () => {
  expect(() => addReleaseSigning('android { }')).toThrow(/expected Expo template/);
});
