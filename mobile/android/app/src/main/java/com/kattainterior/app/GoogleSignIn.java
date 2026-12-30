package com.kattainterior.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.WebView;
import android.widget.Toast;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;

/**
 * Google refuses to work inside an app's web view, so its page opens in the phone's browser.
 * The shop then sends a one-time code back to the app, which only works together with the
 * secret made here. Without a sign-in started in this app, incoming codes are ignored.
 */
class GoogleSignIn {

    private static final String SECRET = "secret";

    private final Activity activity;
    private final SharedPreferences store;
    private String waitingScript;

    GoogleSignIn(Activity activity) {
        this.activity = activity;
        // Kept on disk: Android may close the app while the browser is in front.
        store = activity.getSharedPreferences("google_sign_in", Context.MODE_PRIVATE);
    }

    void start(Uri link) {
        byte[] random = new byte[32];
        new SecureRandom().nextBytes(random);
        String secret = encode(random);
        String next = link.getQueryParameter("next");
        Uri page = new Uri.Builder()
            .scheme("https")
            .authority(LinkRules.SHOP_HOST)
            .path(LinkRules.GOOGLE_PATH)
            .appendQueryParameter("next", next == null ? "/account" : next)
            .appendQueryParameter("app", challenge(secret))
            .build();
        // Opens as a browser tab on top of the app where the browser supports it, else as a normal tab.
        Bundle session = new Bundle();
        session.putBinder("android.support.customtabs.extra.SESSION", null);
        try {
            store.edit().putString(SECRET, secret).apply();
            activity.startActivity(new Intent(Intent.ACTION_VIEW, page).putExtras(session));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(activity, R.string.no_app, Toast.LENGTH_LONG).show();
        }
    }

    /** Takes the answer the browser hands back. */
    void receive(Intent intent, WebView view) {
        Uri answer = intent == null ? null : intent.getData();
        if (answer == null || !(activity.getPackageName() + "://signin").equals(answer.getScheme() + "://" + answer.getHost())) return;
        String secret = store.getString(SECRET, null);
        if (secret == null) return;
        store.edit().remove(SECRET).apply();
        waitingScript = script(answer.getQueryParameter("code"), secret);
        pageReady(view);
    }

    /** The code is swapped from a page of the shop, so the session cookie lands in the app. */
    void pageReady(WebView view) {
        String url = view.getUrl();
        if (waitingScript == null || view.getProgress() < 100 || url == null || !LinkRules.SHOP_HOST.equals(Uri.parse(url).getHost())) return;
        view.evaluateJavascript(waitingScript, null);
        waitingScript = null;
    }

    static String script(String code, String secret) {
        String failed = "location.replace('/login?error=google')";
        if (code == null || !code.matches("[\\w-]{20,100}")) return failed;
        return "fetch('/api/auth/google/app', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: '" +
            code + "', verifier: '" + secret + "' }) })" +
            ".then((r) => r.ok ? r.json() : Promise.reject()).then((d) => location.replace(d.next)).catch(() => " + failed + ")";
    }

    static String challenge(String secret) {
        try {
            return encode(MessageDigest.getInstance("SHA-256").digest(secret.getBytes(StandardCharsets.US_ASCII)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String encode(byte[] bytes) {
        return Base64.encodeToString(bytes, Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP);
    }
}
