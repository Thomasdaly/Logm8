# Public invite-only trial release for LogM8

## Intent

Publish LogM8 on the Apple App Store and Google Play so invited trucking-company trial users can install it from the public listings. Prepare production subscriptions on both platforms while keeping purchase entry points off during the field trial. Preserve the Written Work Diary and fatigue-safety notices.

## Current behavior

- `EXPO_PUBLIC_LOGM8_PILOT=true` wraps the app in Supabase sign-in and the trial notices. The current pilot build accepts the ten assigned `driver01`–`driver10` accounts. The default build skips sign-in and is not the intended invite-only release.
- RevenueCat currently exposes a Test Store panel only in development. The native billing bridge rejects Test Store setup in release builds; there is no production purchase path yet.
- The shared entitlement is `truckrtrackr_pro`; the Test Store catalog has monthly, yearly, and lifetime items. Real Apple and Google products have not been confirmed.
- iOS bundle ID and team are set to `com.thomasdaly.logm8` and `M27AQ3S569`. Android still uses the placeholder `au.example.logm8`.
- App Store Connect already has a LogM8 iOS 1.0 record at **Prepare for Submission**. Its English (Australia) listing fields and screenshots are empty, and it has no in-app purchase products.
- Play Console is a personal developer account with identity verification required; app creation is currently disabled. Complete verification before creating the Play listing or checking the proposed Android package ID.

## Approaches considered

1. **Public listing, invited accounts, billing prepared but unavailable during trial — selected.** Keep the existing Supabase invite gate for trial access. Add production RevenueCat/store configuration and a controlled purchase switch, with the trial release shipping purchases off. Verify purchases in a separate internal test configuration.
2. **Public self-service trial.** Replace the invite gate with open account creation or guest access. Not selected; it changes the requested access model.
3. **Defer production billing.** Ship the trial and add real-store purchase support later. Not selected; subscriptions should be prepared alongside the trial release.

## Goals

- Make a public store listing while requiring an assigned pilot account to use LogM8.
- Keep trial access free and avoid showing purchase controls in the trial release.
- Configure Apple and Google products and RevenueCat mappings so purchases can be enabled after the trial without redesigning billing.
- Keep pilot log data separated by account and retain the current safety notices.
- Provide App Review and Play review with working trial credentials and clear access instructions.

## Non-goals

- Open self-service registration or an automatically expiring in-app trial.
- Charging pilot users during this phase.
- Expanding beyond the current ten accounts until account provisioning is agreed.
- Changing the app’s safety claims or removing the Written Work Diary notices.

## Proposed release behavior

- Build the public trial with the invite-only Supabase gate enabled. Uninvited store users can install the app but cannot enter without an assigned login.
- Keep trial access valid until an invite is revoked; this is not a timed App Store or Google Play free-subscription offer.
- Create matching subscription products on each store: monthly and yearly auto-renewing subscriptions, plus lifetime as a non-consumable. Final identifiers, prices, and any introductory offers must be confirmed before creating products because store product IDs are durable.
- Connect each store app to RevenueCat, map products to `truckrtrackr_pro`, and use platform production SDK keys in store builds. Keep the RevenueCat App Store Connect `.p8` credential in RevenueCat, not in the app.
- Use a build-time billing switch for the public trial listing so purchase entry points stay off. Enabling them after the trial requires a new store build. Use a separate internal QA configuration to test App Store and Google Play sandbox purchases. Do not ship Test Store keys in store builds.
- Once trial access is ready to become paid, enable the purchase UI and apply entitlement checks to the agreed Pro features. Define those features before enabling subscription gating.
- Provide a stable review login. The app owner enters review credentials in the stores’ review-access forms; credentials are not committed to the repository.

## Decisions still needed

- Final Android package ID. Proposed: `com.thomasdaly.logm8`, matching iOS. It must be checked in Play Console before the first app record or upload.
- Confirm store product identifiers and prices, and whether either subscription gets an introductory offer.
- Confirm which features become Pro when billing is enabled.
- Confirm how additional invited accounts will be created after the initial ten, if required.
- Proposed initial store availability is Australia, since the current work/rest rules and safety guidance are Australian. Confirm or change this before creating the listings.

## Constraints and release checks

- App Store Connect app record, paid-app agreements, product metadata, privacy details, support/privacy URLs, screenshots, age rating, and review credentials must be complete.
- Google Play needs identity/account verification, its own app record, confirmed package ID, store listing, billing products, data safety disclosures, and reviewer credentials. If this personal account was created after November 13, 2023, Google requires at least 12 opted-in closed-testers for 14 continuous days and a production-access application before public release.
- Verify the invite-only build on TestFlight and a Google Play test track. Test release binaries with the real-store sandbox, not the RevenueCat Test Store.
- Public store submission/upload remains a final user-controlled release step after the binary and listings are reviewable.
