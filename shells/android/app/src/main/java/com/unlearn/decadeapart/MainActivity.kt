package com.unlearn.decadeapart

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.HapticFeedbackConstants
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject

class MainActivity : ComponentActivity() {
    private lateinit var webView: WebView
    private lateinit var packStore: PackStore
    private lateinit var assetLoader: WebViewAssetLoader

    private val mainHandler = Handler(Looper.getMainLooper())
    private val localHost = "appassets.androidplatform.net"
    private val startUrl = "https://$localHost/"
    @Volatile private var pendingReload = false
    @Volatile private var safeTopCssPx = 0
    @Volatile private var safeBottomCssPx = 0

    private val periodicCheck = object : Runnable {
        override fun run() {
            packStore.checkInBackground(manual = false) { pendingReload = true }
            mainHandler.postDelayed(this, 30 * 60 * 1000L)
        }
    }

    private fun pushSafeInsets() {
        if (!::webView.isInitialized) return
        val js = "document.documentElement.style.setProperty('--unlearn-safe-top','${safeTopCssPx}px');document.documentElement.style.setProperty('--unlearn-safe-bottom','${safeBottomCssPx}px');"
        runOnUiThread { webView.evaluateJavascript(js, null) }
    }

    private fun sendCallback(id: String, ok: Boolean, payload: Any) {
        val wrapper = JSONObject().put("p", payload).toString()
        val js = "window.__unlearnNativeCallback && window.__unlearnNativeCallback(${JSONObject.quote(id)}, $ok, ($wrapper).p);"
        runOnUiThread { if (::webView.isInitialized) webView.evaluateJavascript(js, null) }
    }

    private fun pushEvent(name: String, payload: JSONObject) {
        val js = "window.__unlearnNativeEvent && window.__unlearnNativeEvent(${JSONObject.quote(name)}, $payload);"
        runOnUiThread { if (::webView.isInitialized) webView.evaluateJavascript(js, null) }
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun invoke(id: String, method: String, paramsJson: String) {
            val params = runCatching { JSONObject(paramsJson) }.getOrElse { JSONObject() }
            runOnUiThread { handleMethod(id, method, params) }
        }
    }

    private fun handleMethod(id: String, method: String, params: JSONObject) {
        when (method) {
            "auth.signInWithApple" -> sendCallback(id, false, "apple_sign_in_ios_only")
            "system.openExternal" -> {
                val uri = Uri.parse(params.optString("url"))
                if (uri.scheme == "https" || uri.scheme == "http" || uri.scheme == "mailto") {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                }
                sendCallback(id, true, JSONObject().put("ok", true))
            }
            "system.haptic" -> {
                webView.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                sendCallback(id, true, JSONObject().put("ok", true))
            }
            "system.checkUpdate" -> {
                packStore.checkInBackground(manual = true) { pendingReload = true }
                val ver = runCatching { packageManager.getPackageInfo(packageName, 0).versionName ?: "2.0.0" }.getOrDefault("2.0.0")
                sendCallback(id, true, JSONObject().put("bundleId", packStore.currentBundleId).put("nativeVersion", ver))
            }
            else -> sendCallback(id, false, "unknown_method:$method")
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.TRANSPARENT
        WindowInsetsControllerCompat(window, window.decorView).apply {
            isAppearanceLightStatusBars = true
            isAppearanceLightNavigationBars = true
        }

        packStore = PackStore(this)
        assetLoader = WebViewAssetLoader.Builder()
            .setDomain(localHost)
            .addPathHandler("/", packStore)
            .build()

        val root = FrameLayout(this)
        root.setBackgroundColor(Color.parseColor("#FAF6F0"))
        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#FAF6F0"))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.cacheMode = WebSettings.LOAD_NO_CACHE
            settings.allowFileAccess = false
            addJavascriptInterface(AndroidBridge(), "__unlearnAndroid")
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }

                override fun onPageFinished(view: WebView, url: String?) {
                    val ver = runCatching { packageManager.getPackageInfo(packageName, 0).versionName ?: "2.0.0" }.getOrDefault("2.0.0")
                    view.evaluateJavascript(
                        "window.__UNLEARN_SHELL__='android';window.__UNLEARN_NATIVE_VERSION__=${JSONObject.quote(ver)};",
                        null,
                    )
                    pushSafeInsets()
                }
            }
        }
        root.addView(webView, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        setContentView(root)

        ViewCompat.setOnApplyWindowInsetsListener(root) { _, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val density = resources.displayMetrics.density.coerceAtLeast(1f)
            safeTopCssPx = (bars.top / density).toInt()
            safeBottomCssPx = (bars.bottom / density).toInt()
            pushSafeInsets()
            insets
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })

        webView.loadUrl(startUrl)
        mainHandler.postDelayed(periodicCheck, 1500L)
    }

    override fun onStart() {
        super.onStart()
        pushEvent("app.lifecycle", JSONObject().put("state", "foreground"))
        packStore.checkInBackground(manual = false) { pendingReload = true }
    }

    override fun onStop() {
        super.onStop()
        pushEvent("app.lifecycle", JSONObject().put("state", "background"))
        if (pendingReload) {
            pendingReload = false
            webView.reload()
        }
    }

    override fun onDestroy() {
        mainHandler.removeCallbacks(periodicCheck)
        super.onDestroy()
    }
}
