package au.logm8.billing

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import com.revenuecat.purchases.Purchases
import com.revenuecat.purchases.PurchasesErrorCode
import com.revenuecat.purchases.ui.revenuecatui.activity.PaywallActivityLauncher
import com.revenuecat.purchases.ui.revenuecatui.activity.PaywallResult
import com.revenuecat.purchases.ui.revenuecatui.activity.PaywallResultHandler
import com.revenuecat.purchases.ui.revenuecatui.customercenter.ShowCustomerCenter
import expo.modules.kotlin.activityresult.AppContextActivityResultContract

class BillingActivity : ComponentActivity(), PaywallResultHandler {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val paywall = PaywallActivityLauncher(this, this)
        val customerCenter = registerForActivityResult(ShowCustomerCenter()) { complete("closed") }
        if (!Purchases.isConfigured) {
            complete("unavailable")
            return
        }
        if (savedInstanceState != null) return

        when (intent.getStringExtra("screen")) {
            "paywall" -> paywall.launch(shouldDisplayDismissButton = true)
            "customer-center" -> customerCenter.launch(Unit)
            else -> complete("unavailable")
        }
    }

    override fun onActivityResult(result: PaywallResult) {
        complete(when (result) {
            is PaywallResult.Purchased -> if (result.customerInfo.hasPro()) "active" else "inactive"
            is PaywallResult.Restored -> if (result.customerInfo.hasPro()) "active" else "inactive"
            is PaywallResult.Error -> if (result.error.code == PurchasesErrorCode.PaymentPendingError) "pending" else "unavailable"
            PaywallResult.Cancelled -> "cancelled"
        })
    }

    private fun complete(status: String) {
        setResult(Activity.RESULT_OK, Intent().putExtra("status", status))
        finish()
    }
}

internal class BillingContract : AppContextActivityResultContract<String, String> {
    override fun createIntent(context: Context, input: String) =
        Intent(context, BillingActivity::class.java).putExtra("screen", input)

    override fun parseResult(input: String, resultCode: Int, intent: Intent?): String =
        if (resultCode == Activity.RESULT_OK) intent?.getStringExtra("status") ?: "unavailable" else "cancelled"
}
