import ExpoModulesCore
import RevenueCat
import RevenueCatUI
import SwiftUI
import UIKit

private let proEntitlement = "truckrtrackr_pro"

private extension CustomerInfo {
  var logM8ProActive: Bool { entitlements[proEntitlement]?.isActive == true }
  var logM8BillingStatus: String { logM8ProActive ? "active" : "inactive" }
}

public final class LogM8BillingModule: Module {
  @MainActor private var billingSheet: BillingSheet?

  public func definition() -> ModuleDefinition {
    Name("LogM8Billing")

    AsyncFunction("configure") { (apiKey: String, accountId: String?, promise: Promise) in
      #if DEBUG
      guard apiKey.hasPrefix("test_") else {
        promise.reject("ERR_BILLING_KEY", "Use a RevenueCat Test Store key.")
        return
      }
      if !Purchases.isConfigured {
        Purchases.configure(withAPIKey: apiKey, appUserID: accountId)
      }
      promise.resolve()
      #else
      promise.reject("ERR_BILLING_BUILD", "RevenueCat Test Store requires a debug build.")
      #endif
    }.runOnQueue(.main)

    AsyncFunction("customerInfo") { (promise: Promise) in
      Self.withPurchases(promise) { purchases in
        let info = try await purchases.customerInfo()
        return ["pro": info.logM8ProActive, "products": info.activeSubscriptions.sorted()]
      }
    }

    AsyncFunction("packages") { (promise: Promise) in
      Self.withPurchases(promise) { purchases in
        let offerings = try await purchases.offerings()
        return (offerings.current?.availablePackages ?? []).map { package in
          ["id": package.identifier, "title": package.storeProduct.localizedTitle, "price": package.localizedPriceString]
        }
      }
    }

    AsyncFunction("purchase") { (packageId: String, promise: Promise) in
      Self.withPurchases(promise) { purchases in
        let offerings = try await purchases.offerings()
        guard let package = offerings.current?.availablePackages.first(where: { $0.identifier == packageId }) else {
          return "unavailable"
        }
        do {
          let result = try await purchases.purchase(package: package)
          return result.userCancelled ? "cancelled" : result.customerInfo.logM8BillingStatus
        } catch ErrorCode.purchaseCancelledError {
          return "cancelled"
        } catch ErrorCode.paymentPendingError {
          return "pending"
        }
      }
    }

    AsyncFunction("restore") { (promise: Promise) in
      Self.withPurchases(promise) { purchases in
        try await purchases.restorePurchases().logM8BillingStatus
      }
    }

    AsyncFunction("presentPaywall") { (promise: Promise) in
      Task { @MainActor in
        do {
          guard Purchases.isConfigured else { return promise.resolve("unavailable") }
          if try await Purchases.shared.customerInfo().logM8ProActive {
            return promise.resolve("active")
          }
          guard let sheet = self.prepareSheet(promise, initialStatus: "cancelled") else { return }
          let paywall = PaywallViewController(displayCloseButton: true, dismissRequestedHandler: { controller in
            sheet.dismiss(controller)
          })
          paywall.delegate = sheet
          sheet.present(paywall)
        } catch {
          promise.reject(error)
        }
      }
    }

    AsyncFunction("presentCustomerCenter") { (promise: Promise) in
      Task { @MainActor in
        guard Purchases.isConfigured else { return promise.resolve("unavailable") }
        guard let sheet = self.prepareSheet(promise, initialStatus: "closed") else { return }
        let center = CustomerCenterView(navigationOptions: .init(shouldShowCloseButton: true, onCloseHandler: {
          sheet.dismiss()
        }))
        sheet.present(UIHostingController(rootView: center))
      }
    }
  }

  private static func withPurchases(_ promise: Promise, action: @escaping @MainActor (Purchases) async throws -> Any) {
    Task { @MainActor in
      guard Purchases.isConfigured else {
        promise.reject("ERR_BILLING_SETUP", "RevenueCat has not been configured.")
        return
      }
      do { promise.resolve(try await action(Purchases.shared)) }
      catch { promise.reject(error) }
    }
  }

  @MainActor private func prepareSheet(_ promise: Promise, initialStatus: String) -> BillingSheet? {
    guard billingSheet == nil,
          let presenter = appContext?.utilities?.currentViewController(),
          presenter.viewIfLoaded?.window != nil,
          presenter.presentedViewController == nil else {
      promise.resolve("unavailable")
      return nil
    }
    let sheet = BillingSheet(presenter: presenter, status: initialStatus) { [weak self] status in
      self?.billingSheet = nil
      promise.resolve(status)
    }
    billingSheet = sheet
    return sheet
  }
}

@MainActor private final class BillingSheet: NSObject, UIAdaptivePresentationControllerDelegate, @preconcurrency PaywallViewControllerDelegate {
  private weak var presenter: UIViewController?
  private weak var presented: UIViewController?
  private var onClose: ((String) -> Void)?
  private var status: String

  init(presenter: UIViewController, status: String, onClose: @escaping (String) -> Void) {
    self.presenter = presenter
    self.status = status
    self.onClose = onClose
  }

  func present(_ controller: UIViewController) {
    guard let presenter else {
      status = "unavailable"
      finish()
      return
    }
    presented = controller
    controller.modalPresentationStyle = .pageSheet
    controller.presentationController?.delegate = self
    presenter.present(controller, animated: true)
  }

  func dismiss(_ controller: UIViewController? = nil) {
    guard let controller = controller ?? presented else { return finish() }
    controller.dismiss(animated: true) { self.finish() }
  }

  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) { finish() }

  func paywallViewController(_ controller: PaywallViewController, didFinishPurchasingWith customerInfo: CustomerInfo) {
    status = customerInfo.logM8BillingStatus
  }

  func paywallViewController(_ controller: PaywallViewController, didFinishRestoringWith customerInfo: CustomerInfo) {
    status = customerInfo.logM8BillingStatus
  }

  func paywallViewController(_ controller: PaywallViewController, didFailPurchasingWith error: NSError) {
    status = error.code == ErrorCode.paymentPendingError.rawValue ? "pending" : "unavailable"
  }

  func paywallViewController(_ controller: PaywallViewController, didFailRestoringWith error: NSError) {
    status = "unavailable"
  }

  private func finish() {
    let completion = onClose
    onClose = nil
    completion?(status)
  }
}
