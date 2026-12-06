package au.logm8.billing

import android.content.pm.ApplicationInfo
import com.revenuecat.purchases.CustomerInfo
import com.revenuecat.purchases.PurchaseParams
import com.revenuecat.purchases.Purchases
import com.revenuecat.purchases.PurchasesConfiguration
import com.revenuecat.purchases.PurchasesErrorCode
import com.revenuecat.purchases.PurchasesTransactionException
import com.revenuecat.purchases.awaitCustomerInfo
import com.revenuecat.purchases.awaitOfferings
import com.revenuecat.purchases.awaitPurchase
import com.revenuecat.purchases.awaitRestore
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

internal const val ENTITLEMENT_ID = "truckrtrackr_pro"

internal fun CustomerInfo.hasPro() = entitlements[ENTITLEMENT_ID]?.isActive == true

class LogM8BillingModule : Module() {
    private lateinit var billingLauncher: AppContextActivityResultLauncher<String, String>

    override fun definition() = ModuleDefinition {
        Name("LogM8Billing")

        RegisterActivityContracts {
            billingLauncher = registerForActivityResult(BillingContract())
        }

        AsyncFunction("configure") Coroutine { apiKey: String, accountId: String? ->
            withContext(Dispatchers.Main) {
                val context = checkNotNull(appContext.reactContext).applicationContext
                check(context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) {
                    "RevenueCat Test Store requires a debug build."
                }
                require(apiKey.startsWith("test_")) { "Use the RevenueCat Test Store SDK key." }
                if (!Purchases.isConfigured) {
                    val config = PurchasesConfiguration.Builder(context, apiKey)
                    accountId?.let { config.appUserID(it) }
                    Purchases.configure(config.build())
                }
            }
            Unit
        }

        AsyncFunction("customerInfo") Coroutine { ->
            val info = Purchases.sharedInstance.awaitCustomerInfo()
            mapOf("pro" to info.hasPro(), "products" to info.activeSubscriptions.toList())
        }

        AsyncFunction("packages") Coroutine { ->
            Purchases.sharedInstance.awaitOfferings().current?.availablePackages.orEmpty().map { option ->
                mapOf(
                    "id" to option.identifier,
                    "title" to option.product.title,
                    "price" to option.product.price.formatted,
                )
            }
        }

        AsyncFunction("purchase") Coroutine { packageId: String ->
            val purchases = Purchases.sharedInstance
            val option = purchases.awaitOfferings().current?.availablePackages?.find { it.identifier == packageId }
                ?: error("That package is unavailable in the current offering.")
            try {
                val result = withContext(Dispatchers.Main) {
                    val activity = checkNotNull(appContext.currentActivity) { "Open LogM8 to start a purchase." }
                    purchases.awaitPurchase(PurchaseParams.Builder(activity, option).build())
                }
                if (result.customerInfo.hasPro()) "active" else "inactive"
            } catch (error: PurchasesTransactionException) {
                when {
                    error.userCancelled -> "cancelled"
                    error.code == PurchasesErrorCode.PaymentPendingError -> "pending"
                    else -> throw error
                }
            }
        }

        AsyncFunction("restore") Coroutine { ->
            if (Purchases.sharedInstance.awaitRestore().hasPro()) "active" else "inactive"
        }

        AsyncFunction("presentPaywall") Coroutine { ->
            if (Purchases.sharedInstance.awaitCustomerInfo().hasPro()) "active"
            else withContext(Dispatchers.Main) { billingLauncher.launch("paywall") }
        }

        AsyncFunction("presentCustomerCenter") Coroutine { ->
            check(Purchases.isConfigured)
            withContext(Dispatchers.Main) { billingLauncher.launch("customer-center") }
        }
    }
}
