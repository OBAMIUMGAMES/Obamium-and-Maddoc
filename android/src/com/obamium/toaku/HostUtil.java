package com.obamium.toaku;

import java.util.Arrays;
import java.util.Locale;

/**
 * Pure helpers for {@link BibHost}: picking a display refresh rate and writing the small JSON
 * strings the bridge hands to the page. No Android types here, so this class can be checked on a
 * desktop JVM.
 */
final class HostUtil {
    /**
     * How close two refresh rates must be to count as the same rate, or as an exact multiple of the
     * frame rate the page asked for (Hz). 59.94 matches 60; 120 is 3 x 40.
     */
    static final float RATE_TOLERANCE_HZ = 0.5f;

    private HostUtil() {}

    /**
     * Refresh rates rounded to 0.01 Hz, sorted ascending, with duplicates and non-positive or
     * non-finite values removed.
     *
     * @param rates the rates (Hz); only the first {@code count} are read
     * @param count how many entries of {@code rates} are used
     * @return a new array, possibly empty
     */
    static double[] uniqueRates(float[] rates, int count) {
        double[] out = new double[count];
        int n = 0;
        for (int i = 0; i < count; i++) {
            float r = rates[i];
            if (!(r > 0f) || Float.isInfinite(r)) continue;
            out[n++] = Math.round(r * 100.0) / 100.0;
        }
        Arrays.sort(out, 0, n);
        int m = 0;
        for (int i = 0; i < n; i++) {
            if (m == 0 || out[i] != out[m - 1]) out[m++] = out[i];
        }
        return Arrays.copyOf(out, m);
    }

    /**
     * Which refresh rate to ask for when the page wants {@code hz} frames a second: the smallest rate
     * that is an integer multiple of {@code hz} within {@link #RATE_TOLERANCE_HZ}, so that every frame
     * lasts the same number of vsyncs (40 -> 120, 30 -> 60, 60 -> 60); failing that, the rate closest
     * to {@code hz} (the higher one on a tie).
     *
     * @param rates the refresh rates on offer (Hz); only the first {@code count} are read
     * @param count how many entries of {@code rates} are used
     * @param hz the frame rate the page wants
     * @return the index into {@code rates} of the chosen rate, or -1 when {@code hz} is not a
     *     positive finite number or no rate is on offer
     */
    static int pickRate(float[] rates, int count, float hz) {
        if (!(hz > 0f) || Float.isInfinite(hz)) return -1;
        int best = -1;
        for (int i = 0; i < count; i++) {
            float r = rates[i];
            if (!(r > 0f) || Float.isInfinite(r) || r < hz - RATE_TOLERANCE_HZ) continue;
            int k = Math.round(r / hz);
            if (k < 1 || Math.abs(r - k * hz) > RATE_TOLERANCE_HZ) continue;
            if (best < 0 || r < rates[best]) best = i;
        }
        if (best >= 0) return best;
        float bestGap = Float.POSITIVE_INFINITY;
        for (int i = 0; i < count; i++) {
            float r = rates[i];
            if (!(r > 0f) || Float.isInfinite(r)) continue;
            float gap = Math.abs(r - hz);
            if (best < 0 || gap < bestGap || (gap == bestGap && r > rates[best])) {
                best = i;
                bestGap = gap;
            }
        }
        return best;
    }

    /**
     * A JSON array of numbers. StringBuilder.append(double) is locale independent: never a decimal
     * comma, whatever the phone's language.
     */
    static String jsonNumbers(double[] values) {
        StringBuilder sb = new StringBuilder(8 * values.length + 2).append('[');
        for (int i = 0; i < values.length; i++) {
            if (i > 0) sb.append(',');
            sb.append(values[i]);
        }
        return sb.append(']').toString();
    }

    /** A JSON string literal (quotes included); null is written as the empty string. */
    static String jsonString(String s) {
        if (s == null) s = "";
        StringBuilder sb = new StringBuilder(s.length() + 2).append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': sb.append("\\\""); break;
                case '\\': sb.append("\\\\"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                default:
                    if (c < 0x20 || c == 0x2028 || c == 0x2029) {
                        sb.append(String.format(Locale.ROOT, "\\u%04x", (int) c));
                    } else {
                        sb.append(c);
                    }
            }
        }
        return sb.append('"').toString();
    }

    /**
     * The device description BibHost.deviceInfo() returns: a JSON object with manufacturer, model,
     * device, hardware, socManufacturer, socModel, sdk (a number) and release.
     */
    static String deviceJson(String manufacturer, String model, String device, String hardware,
                             String socManufacturer, String socModel, int sdk, String release) {
        return new StringBuilder(256)
                .append("{\"manufacturer\":").append(jsonString(manufacturer))
                .append(",\"model\":").append(jsonString(model))
                .append(",\"device\":").append(jsonString(device))
                .append(",\"hardware\":").append(jsonString(hardware))
                .append(",\"socManufacturer\":").append(jsonString(socManufacturer))
                .append(",\"socModel\":").append(jsonString(socModel))
                .append(",\"sdk\":").append(sdk)
                .append(",\"release\":").append(jsonString(release))
                .append('}')
                .toString();
    }
}
