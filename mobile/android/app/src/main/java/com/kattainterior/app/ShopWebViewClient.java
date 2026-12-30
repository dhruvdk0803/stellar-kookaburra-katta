package com.kattainterior.app;

import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.widget.Toast;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebViewClient;
import java.net.URISyntaxException;

/** Follows links by {@link LinkRules} and shows the offline page when the shop can't be reached. */
class ShopWebViewClient extends BridgeWebViewClient {

    private static final String HOME = "https://" + LinkRules.SHOP_HOST + "/";

    private final Bridge bridge;
    private String failedUrl = HOME;

    ShopWebViewClient(Bridge bridge) {
        super(bridge);
        this.bridge = bridge;
    }

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        Uri url = request.getUrl();
        boolean mainFrame = request.isForMainFrame();
        switch (LinkRules.decide(url.getScheme(), url.getHost(), url.getPath(), mainFrame)) {
            case STAY:
                return mainFrame && super.shouldOverrideUrlLoading(view, request);
            case OPEN_OUTSIDE:
                openOutside(url);
                return true;
            case RETRY:
                view.loadUrl(failedUrl);
                return true;
            case GOOGLE_SIGN_IN:
                explainGoogle(view);
                return true;
            default:
                return true;
        }
    }

    @Override
    public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
        if (request.isForMainFrame()) failedUrl = request.getUrl().toString();
        super.onReceivedError(view, request, error);
    }

    @Override
    public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
        // The website has its own page for a wrong address; only a shop that is down gets ours.
        if (request.isForMainFrame() && response.getStatusCode() < 500) return;
        if (request.isForMainFrame()) failedUrl = request.getUrl().toString();
        super.onReceivedHttpError(view, request, response);
    }

    private void openOutside(Uri url) {
        try {
            Intent intent;
            if ("intent".equalsIgnoreCase(url.getScheme())) {
                intent = Intent.parseUri(url.toString(), Intent.URI_INTENT_SCHEME);
                // A web page may only reach screens other apps offer to browsers.
                intent.setComponent(null);
                intent.setSelector(null);
                intent.setFlags(0);
            } else {
                intent = new Intent(Intent.ACTION_VIEW, url);
            }
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            bridge.getActivity().startActivity(intent);
        } catch (ActivityNotFoundException | URISyntaxException | SecurityException e) {
            Toast.makeText(bridge.getContext(), R.string.no_app, Toast.LENGTH_LONG).show();
        }
    }

    /** Google refuses to sign anyone in inside an app's own web view. */
    private void explainGoogle(WebView view) {
        new AlertDialog.Builder(bridge.getActivity())
            .setTitle(R.string.google_title)
            .setMessage(R.string.google_message)
            .setPositiveButton(R.string.google_set_password, (dialog, which) -> view.loadUrl(HOME + "forgot-password"))
            .setNegativeButton(R.string.google_use_email, null)
            .show();
    }
}
