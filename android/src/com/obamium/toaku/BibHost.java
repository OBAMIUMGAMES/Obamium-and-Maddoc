package com.obamium.toaku;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.BatteryManager;
import android.os.Build;
import android.os.PowerManager;
import android.view.Display;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

/**
 * The page's window into the phone: thermal state, battery, display refresh rate, sharing. Exposed
 * to JavaScript as {@code window.BibHost} by MainActivity and read by src/js/perf/device.js.
 *
 * <p>Security: the WebView only ever loads our own page, file:///android_asset/www/index.html, never
 * remote content, so no third-party page can reach these methods; and only the methods annotated
 * with {@link JavascriptInterface} are visible to JavaScript at all.
 *
 * <p>Threads: WebView calls these methods on its own background thread ("JavaBridge"), not the UI
 * thread, so whatever touches the window or a View is posted with runOnUiThread.
 *
 * <p>Every method answers on any API level from 24 up and never throws into the page: where the
 * phone cannot answer, it returns the "not available" value documented on the method.
 */
public final class BibHost {
    /** The name the page sees: {@code window.BibHost}. */
    static final String JS_NAME = "BibHost";
    /** getThermalHeadroom accepts a forecast of 0 to 60 seconds; anything else is clamped into it. */
    private static final int MAX_FORECAST_SECONDS = 60;

    private final Activity activity;
    private final WebView webView;
    private final PowerManager power;
    private volatile boolean closed;

    BibHost(Activity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
        this.power = (PowerManager) activity.getSystemService(Context.POWER_SERVICE);
    }

    /** Called from MainActivity.onDestroy: calls still in flight no longer touch the window or the view. */
    void close() {
        closed = true;
    }

    /**
     * The thermal status, PowerManager.THERMAL_STATUS_*: 0 none, 1 light, 2 moderate, 3 severe,
     * 4 critical, 5 emergency, 6 shutdown.
     *
     * @return the status on Android 10 (API 29) and later, else -1
     */
    @JavascriptInterface
    public int thermalStatus() {
        if (Build.VERSION.SDK_INT < 29 || power == null) return -1;
        try {
            return power.getCurrentThermalStatus();
        } catch (RuntimeException | LinkageError e) {
            return -1;
        }
    }

    /**
     * The thermal headroom forecast {@code forecastSeconds} ahead: 0 is cool, 1.0 is where severe
     * throttling starts (it can exceed 1). Android rate-limits it: asked more than about once a second
     * it answers NaN, which this returns as -1.
     *
     * @param forecastSeconds 0 to 60 (clamped)
     * @return the headroom on Android 11 (API 30) and later, else -1
     */
    @JavascriptInterface
    public float thermalHeadroom(int forecastSeconds) {
        if (Build.VERSION.SDK_INT < 30 || power == null) return -1f;
        int s = forecastSeconds < 0 ? 0 : Math.min(forecastSeconds, MAX_FORECAST_SECONDS);
        try {
            float h = power.getThermalHeadroom(s);
            return Float.isNaN(h) || Float.isInfinite(h) ? -1f : h;
        } catch (RuntimeException | LinkageError e) {
            return -1f;
        }
    }

    /**
     * The battery's temperature in degrees C, from the sticky ACTION_BATTERY_CHANGED broadcast.
     *
     * @return degrees C, or -1 when the phone does not say
     */
    @JavascriptInterface
    public float batteryTemp() {
        Intent b = battery();
        if (b == null) return -1f;
        int tenths = b.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Integer.MIN_VALUE);
        return tenths == Integer.MIN_VALUE ? -1f : tenths / 10f;
    }

    /**
     * Whether the phone is on a charger (plugged in, or reporting that it is charging).
     *
     * @return false also when the phone does not say
     */
    @JavascriptInterface
    public boolean charging() {
        Intent b = battery();
        if (b == null) return false;
        int plugged = b.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0);
        int status = b.getIntExtra(BatteryManager.EXTRA_STATUS, BatteryManager.BATTERY_STATUS_UNKNOWN);
        return plugged != 0 || status == BatteryManager.BATTERY_STATUS_CHARGING;
    }

    /**
     * The display's current refresh rate (Hz).
     *
     * @return the rate, or 0 when unknown
     */
    @JavascriptInterface
    public float refreshRate() {
        Display d = display();
        if (d == null) return 0f;
        try {
            return d.getRefreshRate();
        } catch (RuntimeException e) {
            return 0f;
        }
    }

    /**
     * The refresh rates the display offers at its current resolution, as a JSON array sorted
     * ascending, rounded to 0.01 Hz and without duplicates, e.g. "[60.0,120.0]".
     *
     * @return the array, or "[]" when unknown
     */
    @JavascriptInterface
    public String refreshRates() {
        Display d = display();
        if (d == null) return "[]";
        try {
            Display.Mode[] modes = sameResolutionModes(d);
            float[] rates = new float[modes.length];
            for (int i = 0; i < modes.length; i++) rates[i] = modes[i].getRefreshRate();
            return HostUtil.jsonNumbers(HostUtil.uniqueRates(rates, rates.length));
        } catch (RuntimeException e) {
            return "[]";
        }
    }

    /**
     * Asks the display for the refresh rate that suits {@code hz} frames a second: among the modes
     * at the current resolution, the smallest rate that is an integer multiple of {@code hz} (40 ->
     * 120, 30 -> 60), else the closest rate (HostUtil.pickRate). It sets the window's
     * preferredDisplayModeId and preferredRefreshRate on the UI thread. {@code hz <= 0} clears the
     * request (preferredDisplayModeId 0: the system decides again).
     *
     * <p>This is a request, not a guarantee: the system (battery saver, the phone's own motion
     * smoothness setting, a game booster) may keep another rate. Read refreshRate() back to know.
     * Surface.setFrameRate is not used: it needs a Surface, and the WebView's surface is not ours.
     *
     * @param hz the frame rate the page will render at, or 0 to clear
     * @return true when a mode was found and requested (or the request was cleared), false when the
     *     display offers no mode or cannot be read
     */
    @JavascriptInterface
    public boolean setFrameRate(float hz) {
        if (!(hz > 0f) || Float.isInfinite(hz)) {
            applyDisplayMode(0, 0f);
            return true;
        }
        Display d = display();
        if (d == null) return false;
        try {
            Display.Mode[] modes = sameResolutionModes(d);
            float[] rates = new float[modes.length];
            for (int i = 0; i < modes.length; i++) rates[i] = modes[i].getRefreshRate();
            int pick = HostUtil.pickRate(rates, rates.length, hz);
            if (pick < 0) return false;
            applyDisplayMode(modes[pick].getModeId(), modes[pick].getRefreshRate());
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }

    /**
     * What phone this is: a JSON object with manufacturer, model, device, hardware,
     * socManufacturer and socModel (Android 12, API 31, and later; else ""), sdk (a number) and
     * release.
     *
     * @return the JSON object, or "{}" if it cannot be built
     */
    @JavascriptInterface
    public String deviceInfo() {
        try {
            String socManufacturer = "";
            String socModel = "";
            if (Build.VERSION.SDK_INT >= 31) {
                socManufacturer = Build.SOC_MANUFACTURER;
                socModel = Build.SOC_MODEL;
            }
            return HostUtil.deviceJson(Build.MANUFACTURER, Build.MODEL, Build.DEVICE, Build.HARDWARE,
                    socManufacturer, socModel, Build.VERSION.SDK_INT, Build.VERSION.RELEASE);
        } catch (RuntimeException | LinkageError e) {
            return "{}";
        }
    }

    /**
     * Opens the system share sheet with {@code text} as plain text (for sending benchmark results).
     * The share sheet covers the game, so the activity pauses (onPause) while it is open.
     */
    @JavascriptInterface
    public void share(String text) {
        final Intent send = new Intent(Intent.ACTION_SEND);
        send.setType("text/plain");
        send.putExtra(Intent.EXTRA_TEXT, text == null ? "" : text);
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (closed) return;
                try {
                    activity.startActivity(Intent.createChooser(send, null));
                } catch (ActivityNotFoundException e) {
                    // No app takes plain text: nothing to do.
                } catch (RuntimeException e) {
                    // The text was too large for the binder, or the activity is finishing.
                }
            }
        });
    }

    /** Keeps the screen on (true) or lets it sleep on the system's timeout (false). */
    @JavascriptInterface
    public void setKeepScreenOn(final boolean on) {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (closed) return;
                Window w = activity.getWindow();
                if (on) w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else w.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
        });
    }

    /**
     * Draws the WebView in a hardware layer (true) or in none (false, the default MainActivity
     * sets since 0.39.1). An A/B switch for measuring on the phone.
     */
    @JavascriptInterface
    public void setHardwareLayer(final boolean on) {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (closed) return;
                webView.setLayerType(on ? View.LAYER_TYPE_HARDWARE : View.LAYER_TYPE_NONE, null);
            }
        });
    }

    // ---------------------------------------------------------------------------------------------

    /** Sets the window's preferred display mode and refresh rate on the UI thread (0, 0: no preference). */
    private void applyDisplayMode(final int modeId, final float rate) {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (closed) return;
                try {
                    Window w = activity.getWindow();
                    WindowManager.LayoutParams lp = w.getAttributes();
                    if (lp.preferredDisplayModeId == modeId && lp.preferredRefreshRate == rate) return;
                    lp.preferredDisplayModeId = modeId;
                    lp.preferredRefreshRate = rate;
                    w.setAttributes(lp);
                } catch (RuntimeException e) {
                    // The window is going away: nothing to set.
                }
            }
        });
    }

    /** The display the activity is on, or null. */
    private Display display() {
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                Display d = activity.getDisplay();
                if (d != null) return d;
            }
            return activity.getWindowManager().getDefaultDisplay();
        } catch (RuntimeException | LinkageError e) {
            return null;
        }
    }

    /** The display's supported modes at the current mode's resolution (the current mode included). */
    private static Display.Mode[] sameResolutionModes(Display d) {
        Display.Mode current = d.getMode();
        Display.Mode[] all = d.getSupportedModes();
        int w = current.getPhysicalWidth();
        int h = current.getPhysicalHeight();
        int n = 0;
        for (Display.Mode m : all) {
            if (m.getPhysicalWidth() == w && m.getPhysicalHeight() == h) n++;
        }
        if (n == 0) return new Display.Mode[] {current};
        Display.Mode[] out = new Display.Mode[n];
        int k = 0;
        for (Display.Mode m : all) {
            if (m.getPhysicalWidth() == w && m.getPhysicalHeight() == h) out[k++] = m;
        }
        return out;
    }

    /** The sticky ACTION_BATTERY_CHANGED broadcast, or null. */
    private Intent battery() {
        try {
            return activity.getApplicationContext()
                    .registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        } catch (RuntimeException e) {
            return null;
        }
    }
}
