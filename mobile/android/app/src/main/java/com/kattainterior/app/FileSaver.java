package com.kattainterior.app;

import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import java.io.IOException;
import java.io.OutputStream;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Saves files the page makes itself (the admin's CSV files), which a web view can't do alone. */
class FileSaver {

    private static final int TRIES = 50;
    private static final int WAIT_MS = 200;

    private final AppCompatActivity activity;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ActivityResultLauncher<String> picker;
    private byte[] waiting;

    FileSaver(AppCompatActivity activity) {
        this.activity = activity;
        picker = activity.registerForActivityResult(new ActivityResultContracts.CreateDocument("text/csv"), this::write);
    }

    void save(WebView view, String url) {
        if (!url.startsWith("blob:https://" + LinkRules.SHOP_HOST + "/")) return;
        // Read at once: the page drops the file a second after offering it.
        view.evaluateJavascript(
            "(() => { window.__kattaFile = null; fetch(" + JSONObject.quote(url) + ").then((r) => r.blob()).then((b) => {" +
            "const reader = new FileReader();" +
            "reader.onload = () => { window.__kattaFile = reader.result.split(',')[1] || ''; };" +
            "reader.readAsDataURL(b); }).catch(() => { window.__kattaFile = false; }); })()",
            null
        );
        collect(view, TRIES);
    }

    private void collect(WebView view, int triesLeft) {
        view.evaluateJavascript("window.__kattaFile", (result) -> {
            if (result == null || result.equals("null")) {
                if (triesLeft > 0) handler.postDelayed(() -> collect(view, triesLeft - 1), WAIT_MS);
                else tell(R.string.file_failed);
                return;
            }
            try {
                waiting = Base64.decode(new JSONArray("[" + result + "]").getString(0), Base64.DEFAULT);
                picker.launch("katta-products.csv");
            } catch (JSONException | IllegalArgumentException e) {
                tell(R.string.file_failed);
            }
        });
    }

    private void write(Uri target) {
        byte[] content = waiting;
        waiting = null;
        if (target == null) return;
        if (content == null) {
            tell(R.string.file_failed);
            return;
        }
        try (OutputStream out = activity.getContentResolver().openOutputStream(target)) {
            if (out == null) throw new IOException("No file to write to");
            out.write(content);
            tell(R.string.file_saved);
        } catch (IOException e) {
            tell(R.string.file_failed);
        }
    }

    private void tell(int message) {
        Toast.makeText(activity, message, Toast.LENGTH_LONG).show();
    }
}
