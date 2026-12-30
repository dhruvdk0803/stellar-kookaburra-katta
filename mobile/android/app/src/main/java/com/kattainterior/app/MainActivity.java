package com.kattainterior.app;

import android.content.Intent;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebBackForwardList;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private GoogleSignIn google;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        FileSaver files = new FileSaver(this);
        super.onCreate(savedInstanceState);
        // Missing when the phone has no usable web view; Capacitor then shows its own message.
        if (getBridge() == null) return;

        WebView view = getBridge().getWebView();
        google = new GoogleSignIn(this);
        getBridge().setWebViewClient(new ShopWebViewClient(getBridge(), google));
        view.setDownloadListener((url, userAgent, disposition, type, length) -> files.save(view, url));

        google.receive(getIntent(), view);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                int steps = stepsBack(view);
                if (steps > 0) view.goBackOrForward(-steps);
                // Kept in the background, so the shop is still there on return.
                else moveTaskToBack(true);
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        // Capacitor also calls this while starting, before the page exists; onCreate covers that.
        if (google != null) google.receive(intent, getBridge().getWebView());
    }

    @Override
    public void onPause() {
        super.onPause();
        // Android saves cookies up to half a minute late; closing the app sooner would sign the customer out.
        CookieManager.getInstance().flush();
    }

    /** How far Back goes, passing over the offline page and the failed page before it. 0 when there is nowhere to go. */
    private static int stepsBack(WebView view) {
        WebBackForwardList pages = view.copyBackForwardList();
        int current = pages.getCurrentIndex();
        int index = isOffline(pages, current) ? current - 2 : current - 1;
        while (index >= 0 && isOffline(pages, index)) index -= 2;
        return index >= 0 ? current - index : 0;
    }

    private static boolean isOffline(WebBackForwardList pages, int index) {
        return index >= 0 && pages.getItemAtIndex(index).getUrl().endsWith("/offline.html");
    }
}
