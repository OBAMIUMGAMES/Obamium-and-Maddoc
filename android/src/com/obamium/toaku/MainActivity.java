package com.obamium.toaku;

import android.app.Activity;
import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * Hosts the WebGL game (assets/www/index.html) in a fullscreen, immersive WebView, with a bridge
 * to the phone's thermal state and display refresh rate (window.BibHost, see BibHost).
 */
public class MainActivity extends Activity {
    private WebView webView;
    private BibHost host;
    /** Android 10+ only; null below it or when the phone has no thermal service. */
    private ThermalWatch thermalWatch;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_FULLSCREEN);
        if (Build.VERSION.SDK_INT >= 28) {
            getWindow().getAttributes().layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        // The diagnostic build is debuggable (AndroidManifest.xml): then Chrome's remote DevTools
        // (chrome://inspect over USB) can attach to the page and record its performance, as Android GPU
        // Inspector and Arm Streamline can attach to the app. A store build drops android:debuggable,
        // and with it this (design/mata-nui/TA_KORO_PERFORMANCE_REGRESSION.md, on-device profiling).
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
        webView = new WebView(this);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient());
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        // The page's bridge to the phone (src/js/perf/device.js). Safe to expose: this WebView only
        // ever loads our own page, file:///android_asset/www/index.html (below), never remote content,
        // and only BibHost's @JavascriptInterface methods are reachable from JavaScript.
        host = new BibHost(this, webView);
        webView.addJavascriptInterface(host, BibHost.JS_NAME);
        setContentView(webView);
        hideSystemUi();
        startThermalWatch();
        webView.loadUrl("file:///android_asset/www/index.html");
    }

    /** Android 10+: forwards thermal status changes to the page as window.__thermal(status). */
    private void startThermalWatch() {
        if (Build.VERSION.SDK_INT < 29) return;
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm == null) return;
            thermalWatch = new ThermalWatch(pm, webView);
            thermalWatch.start();
        } catch (RuntimeException | LinkageError e) {
            thermalWatch = null; // no thermal service on this phone: the page polls and reads -1
        }
    }

    private void hideSystemUi() {
        webView.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUi();
    }

    @Override
    protected void onPause() {
        super.onPause();
        webView.evaluateJavascript("window.__pauseGame && window.__pauseGame()", null);
        webView.onPause();
        // Stops the page's JavaScript timers too (setTimeout/setInterval) while the game is not on
        // screen. Process-wide, which is fine: this is the app's only WebView.
        webView.pauseTimers();
    }

    @Override
    protected void onResume() {
        super.onResume();
        webView.resumeTimers();
        webView.onResume();
        webView.evaluateJavascript("window.__resumeGame && window.__resumeGame()", null);
    }

    @Override
    protected void onDestroy() {
        if (thermalWatch != null) {
            thermalWatch.stop();
            thermalWatch = null;
        }
        if (host != null) host.close();
        if (webView != null) {
            ViewParent parent = webView.getParent();
            if (parent instanceof ViewGroup) ((ViewGroup) parent).removeView(webView);
            webView.destroy();
        }
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        webView.evaluateJavascript("window.__backPressed ? window.__backPressed() : false", null);
    }
}
