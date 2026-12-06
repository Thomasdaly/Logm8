# RevenueCat on Android

LogM8 uses the native RevenueCat Android SDK and UI library at **11.5.0**. The code lives in an Expo local module, so regenerating the Android project preserves the integration. The Test Store panel appears in Android debug builds with a Test Store key.

## 1. Build the native module

The [Gradle configuration](../apps/mobile/modules/logm8-billing/android/build.gradle) already includes both dependencies. Expo autolinks the module, and Maven Central is configured in the generated Android project.

```groovy
dependencies {
  implementation 'com.revenuecat.purchases:purchases:11.5.0'
  implementation 'com.revenuecat.purchases:purchases-ui:11.5.0'
}
```

Set `EXPO_PUBLIC_REVENUECAT_ANDROID_TEST_KEY` in `apps/mobile/.env.local` to the public `test_` key from the RevenueCat project. Run the project on an Android emulator or device with the Android SDK and Java configured.

```sh
cd apps/mobile
pnpm exec expo run:android
```

Complete onboarding and open Settings → **RevenueCat Test Store**. The SDK is configured once. A signed-in pilot driver uses the Supabase user ID as their RevenueCat App User ID. The debug panel uses an anonymous RevenueCat ID when the app is running outside the pilot. [RevenueCat Android installation](https://www.revenuecat.com/docs/getting-started/installation/android) · [Identifying customers](https://www.revenuecat.com/docs/customers/identifying-customers)

## 2. Verify the product catalog

The public Test Store response shows all three packages in the `default` offering. The product-to-entitlement mapping confirms each grants `truckrtrackr_pro`.

| Test Store product ID | Purchase type | Offering package |
|---|---|---|
| `lifetime` | One-time purchase with lifetime access | `$rc_lifetime` |
| `yearly` | Annual auto-renewing subscription | `$rc_annual` |
| `monthly` | Monthly auto-renewing subscription | `$rc_monthly` |

In **Product catalog → Entitlements**, create `truckrtrackr_pro` if needed and attach all three products. In **Product catalog → Offerings → default**, verify the package assignments and set the offering as current. Use RevenueCat’s localized product price when showing packages. [Configuring products](https://www.revenuecat.com/docs/projects/configuring-products)

## 3. Publish a paywall and set up Customer Center

Open the app’s **Show test paywall** action. RevenueCat supplies its default paywall for the current offering. To use a branded design, open **Paywalls** in RevenueCat, create one for `default`, add the desired packages, preview it on Android, and publish it. The SDK skips the paywall for a customer who already has `truckrtrackr_pro` and returns the customer’s access state. [Paywall setup](https://www.revenuecat.com/docs/tools/paywalls) · [Android presentation](https://www.revenuecat.com/docs/tools/paywalls/displaying-paywalls#default-paywall)

Configure the app’s help, restore and subscription management options in **Customer Center**, then open **Open Customer Center** in Settings. Test the presentation and dismissal with the Test Store. Verify Play subscription management separately with a Play license tester. [Android Customer Center](https://www.revenuecat.com/docs/tools/customer-center/customer-center-integration-android)

## 4. Follow the Kotlin implementation

- [LogM8BillingModule.kt](../apps/mobile/modules/logm8-billing/android/src/main/java/au/logm8/billing/LogM8BillingModule.kt) contains the full implementation for `PurchasesConfiguration`, current offerings, `CustomerInfo`, `PurchaseParams`, purchase and restore. It checks `CustomerInfo.entitlements["truckrtrackr_pro"]?.isActive == true` and distinguishes cancellation and pending transactions from errors.
- [BillingActivity.kt](../apps/mobile/modules/logm8-billing/android/src/main/java/au/logm8/billing/BillingActivity.kt) registers the Paywall and Customer Center launchers during `onCreate` and reports the paywall result back to Expo. Purchases and restores use the `CustomerInfo` from the completed transaction.
- [RevenueCatTestPanel.tsx](../apps/mobile/src/components/RevenueCatTestPanel.tsx) presents the current packages, catches provider errors, refreshes customer access after Customer Center closes, and provides a user-initiated restore action. Pending and cancelled purchases leave existing access intact.

## 5. Verify purchases and prepare Google Play billing

Use a fresh test identity for each product. Open and cancel the paywall once, simulate a purchase, check that Pro changes to active, and exercise restore and Customer Center. Check that an unsuccessful or pending purchase leaves Pro inactive on a fresh account. Keep work/rest logging and fatigue alerts independent of billing state. [Test Store](https://www.revenuecat.com/docs/test-and-launch/sandbox/test-store) · [Customer info](https://www.revenuecat.com/docs/customers/customer-info)

For production, register the final Android app ID in Google Play, create and activate the real products and subscription base plans, link the Google Play app in RevenueCat, and attach its products to the same packages and entitlement. Configure the Android app with its real public RevenueCat SDK key when implementing the production purchase entry point. Verify on a Google Play test track before release. The Test Store bridge requires a debuggable build and a `test_` key. [Google Play configuration](https://www.revenuecat.com/docs/getting-started/installation/android)
