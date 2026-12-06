# RevenueCat on iPhone and iPad

The [Swift billing module](../apps/mobile/modules/logm8-billing/ios/LogM8BillingModule.swift) uses RevenueCat and RevenueCatUI 5.105.0. Expo autolinks the [podspec](../apps/mobile/modules/logm8-billing/ios/LogM8Billing.podspec) into the iOS app. Both platforms use the same portal, trial logins and `truckrtrackr_pro` entitlement.

## Run the iOS Test Store

1. In `apps/mobile/.env.local`, set `EXPO_PUBLIC_REVENUECAT_IOS_TEST_KEY` to the public RevenueCat Test Store key for the same project as Android. Keep the normal pilot Supabase settings enabled to test a `driver01` through `driver10` login.
2. Run `pnpm exec expo run:ios` from `apps/mobile` to rebuild the native app and start Metro. A native debug build is required for the Test Store bridge.
3. Sign in, finish onboarding, and open **Settings → RevenueCat Test Store**. The current offering contains the monthly and yearly subscriptions and the lifetime purchase.
4. Open **Show test paywall**. Use a fresh tester to try a simulated purchase, verify **Pro access is active**, and exercise restore and Customer Center. Use the same pilot account on Android to check access across devices. Keep logging and fatigue alerts outside the subscription checks.

The Swift bridge checks `CustomerInfo.entitlements["truckrtrackr_pro"]?.isActive`, uses the current offering and store-formatted prices, and handles pending and cancelled payments. UIKit presents the RevenueCat paywall, and the Customer Center refreshes access when it closes. [RevenueCat iOS setup](https://www.revenuecat.com/docs/getting-started/installation/ios) · [Test Store](https://www.revenuecat.com/docs/test-and-launch/sandbox/test-store)

## TestFlight setup

1. LogM8’s iOS bundle ID is `com.thomasdaly.logm8`, and its Apple Developer Team ID is `M27AQ3S569`. The Watch target uses the phone identifier with the `.watchkitapp` suffix.
2. Use those identifiers for signing and create the app record in App Store Connect. Keep the pilot Supabase configuration and trial notices in the build for the trucking company.
3. For App Store billing tests, add the iOS app to the RevenueCat project, map the App Store products to the same entitlement and offering, and wire up the Apple-specific SDK key and release billing entry point. TestFlight uses Apple’s sandbox for in-app purchases. The debug-only Test Store key is for local builds.
4. Archive and upload the signed iOS build with `pnpm --filter @logm8/mobile build:ios` (or `build:ios --no-upload` for a signed `.ipa` only; see the header of `apps/mobile/scripts/build-ios-testflight.sh` for signing options), then configure external testing in TestFlight. Apple may review the first build before the trucking company can join. [App Store Connect app record](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app/) · [TestFlight overview](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/)
