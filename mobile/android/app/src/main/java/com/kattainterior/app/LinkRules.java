package com.kattainterior.app;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/** Decides where a tapped link goes. Free of Android classes, so it can be tested on its own. */
final class LinkRules {

    enum Action { STAY, OPEN_OUTSIDE, RETRY, GOOGLE_SIGN_IN, IGNORE }

    static final String SHOP_HOST = "www.kattainterior.in";
    /** Capacitor opens the app's own offline page at this host. */
    private static final String OFFLINE_HOST = "localhost";
    static final String RETRY_PATH = "/app-retry";
    static final String GOOGLE_PATH = "/api/auth/google";

    /** Phone, mail, WhatsApp and the payment apps Razorpay can hand over to. */
    private static final Set<String> APP_SCHEMES = new HashSet<>(Arrays.asList(
        "tel", "mailto", "sms", "geo", "whatsapp", "intent", "upi", "tez", "gpay", "phonepe", "paytmmp", "credpay", "bhim"
    ));

    private LinkRules() {}

    static Action decide(String scheme, String host, String path, boolean mainFrame) {
        String kind = scheme == null ? "" : scheme.toLowerCase(Locale.ROOT);
        if (kind.equals("blob") || kind.equals("data") || kind.equals("about")) return Action.STAY;
        if (APP_SCHEMES.contains(kind)) return Action.OPEN_OUTSIDE;
        if (!kind.equals("https") && !kind.equals("http")) return Action.IGNORE;
        // Parts inside a page, such as Razorpay's payment form and the bank's page in it.
        if (!mainFrame) return Action.STAY;
        if (kind.equals("https") && OFFLINE_HOST.equalsIgnoreCase(host)) return RETRY_PATH.equals(path) ? Action.RETRY : Action.IGNORE;
        if (!kind.equals("https") || !SHOP_HOST.equalsIgnoreCase(host)) return Action.OPEN_OUTSIDE;
        if (GOOGLE_PATH.equals(path)) return Action.GOOGLE_SIGN_IN;
        return Action.STAY;
    }
}
