package com.obamium.toaku;

import android.os.PowerManager;
import android.webkit.WebView;

/**
 * Android 10 (API 29) and later only: tells the page each thermal status change as
 * {@code window.__thermal(status)} (src/js/perf/device.js onThermal).
 *
 * <p>Kept in its own class so that phones below Android 10 never load the
 * PowerManager.OnThermalStatusChangedListener type: MainActivity creates a ThermalWatch only behind
 * an {@code SDK_INT >= 29} check. Android calls the listener on the main thread (the one-argument
 * addThermalStatusListener uses the main looper), once with the current status right after
 * registration and then on every change.
 */
final class ThermalWatch {
    private final PowerManager power;
    private final WebView webView;
    private PowerManager.OnThermalStatusChangedListener listener;
    private boolean stopped;

    ThermalWatch(PowerManager power, WebView webView) {
        this.power = power;
        this.webView = webView;
    }

    /** Starts listening (main thread). */
    void start() {
        if (listener != null || stopped) return;
        listener = new PowerManager.OnThermalStatusChangedListener() {
            @Override
            public void onThermalStatusChanged(int status) {
                if (stopped) return;
                webView.evaluateJavascript("window.__thermal && window.__thermal(" + status + ")", null);
            }
        };
        power.addThermalStatusListener(listener);
    }

    /** Stops listening (main thread); a change already queued is dropped. */
    void stop() {
        stopped = true;
        if (listener == null) return;
        try {
            power.removeThermalStatusListener(listener);
        } catch (RuntimeException e) {
            // Not registered any more: nothing to remove.
        }
        listener = null;
    }
}
