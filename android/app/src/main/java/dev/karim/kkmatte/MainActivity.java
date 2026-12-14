package dev.karim.kkmatte;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.webkit.WebViewAssetLoader;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * The whole app is the page: a WebView on the copy of kk-matte.html that ships in assets/www.
 * Nothing is fetched from the network, and the app does not even ask for the INTERNET
 * permission, so the video never leaves the phone.
 *
 * The page is served over https://appassets.androidplatform.net (WebViewAssetLoader) instead of
 * file://, and every response carries COOP + COEP. That makes the page cross-origin isolated,
 * which is what gives the model SharedArrayBuffer and more than one wasm thread. On file://
 * those headers cannot exist, so the model always ran on a single thread.
 *
 * Two pieces of native plumbing the page needs:
 *  - the file picker: the tool takes a video from the user's gallery;
 *  - saving the outputs: the page builds blobs, and a WebView does not save blobs on its own.
 *    AndroidSave writes them into Downloads through MediaStore.
 */
public class MainActivity extends Activity {
    private static final int PICK_FILE = 1001;
    private static final int ASK_WRITE = 1002;
    private static final String ASSET_URL = "https://appassets.androidplatform.net/assets/www/kk-matte.html";
    private static final String FILE_URL = "file:///android_asset/www/kk-matte.html";

    private WebView web;
    private ValueCallback<Uri[]> pendingPick;
    private boolean fellBack;

    private OutputStream saveStream;
    private Uri saveUri;
    private String saveName;
    private long saveBytes;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);

        if (Build.VERSION.SDK_INT < 29
                && checkSelfPermission(android.Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] { android.Manifest.permission.WRITE_EXTERNAL_STORAGE }, ASK_WRITE);
        }

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);        // the page keeps the language and model choice in localStorage
        s.setAllowFileAccess(false);         // the page is served over https now, it needs no file:// access
        s.setAllowContentAccess(true);       // the picker hands back content:// uris
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                WebResourceResponse r = loader.shouldInterceptRequest(req.getUrl());
                if (r == null) return null;
                // العزل بين الأصلين: من غيره مفيش SharedArrayBuffer، وبالتالي thread واحد للموديل
                Map<String, String> h = new HashMap<>();
                h.put("Cross-Origin-Opener-Policy", "same-origin");
                h.put("Cross-Origin-Embedder-Policy", "require-corp");
                h.put("Cross-Origin-Resource-Policy", "same-origin");
                r.setResponseHeaders(h);
                return r;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                // شبكة أمان: لو الأصل الجديد فشل لأي سبب، الصفحة تفتح من الملف زي الأول
                if (req.isForMainFrame() && !fellBack) {
                    fellBack = true;
                    view.loadUrl(FILE_URL);
                }
            }
        });

        web.addJavascriptInterface(new Saver(), "AndroidSave");

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (pendingPick != null) pendingPick.onReceiveValue(null);
                pendingPick = cb;
                try {
                    Intent i = params.createIntent();
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    startActivityForResult(i, PICK_FILE);
                    return true;
                } catch (Exception e) {
                    pendingPick = null;
                    return false;
                }
            }
        });

        setContentView(web);
        web.loadUrl(ASSET_URL);
    }

    /** كتابة ملفات الخرج في مجلد التنزيلات — بديل عن مسار التنزيل اللي الـWebView مش بيمسكه. */
    private class Saver {
        @JavascriptInterface
        public boolean available() {
            return true;
        }

        @JavascriptInterface
        public String begin(String name, String mime) {
            try {
                closeQuietly();
                saveBytes = 0;
                if (Build.VERSION.SDK_INT < 29
                        && checkSelfPermission(android.Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                    return "ERR مفيش إذن كتابة في التنزيلات";
                }
                saveName = (name == null || name.isEmpty()) ? "skreen-output" : name.replaceAll("[^A-Za-z0-9._-]", "_");
                String type = (mime == null || mime.isEmpty()) ? "application/octet-stream" : mime;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Downloads.DISPLAY_NAME, saveName);
                    v.put(MediaStore.Downloads.MIME_TYPE, type);
                    v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    v.put(MediaStore.Downloads.IS_PENDING, 1);
                    saveUri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (saveUri == null) return "ERR no target";
                    saveStream = getContentResolver().openOutputStream(saveUri);
                } else {
                    File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                    if (!dir.exists() && !dir.mkdirs()) return "ERR no folder";
                    saveStream = new FileOutputStream(new File(dir, saveName));
                }
                return saveStream == null ? "ERR no stream" : "OK";
            } catch (Exception e) {
                return "ERR " + e.getMessage();
            }
        }

        @JavascriptInterface
        public String chunk(String b64) {
            try {
                if (saveStream == null) return "ERR closed";
                byte[] b = Base64.decode(b64, Base64.DEFAULT);
                saveStream.write(b);
                saveBytes += b.length;
                return "OK";
            } catch (Exception e) {
                return "ERR " + e.getMessage();
            }
        }

        @JavascriptInterface
        public String end() {
            try {
                if (saveStream != null) {
                    saveStream.flush();
                    saveStream.close();
                }
                saveStream = null;
                if (Build.VERSION.SDK_INT >= 29 && saveUri != null) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Downloads.IS_PENDING, 0);
                    getContentResolver().update(saveUri, v, null, null);
                    saveUri = null;
                }
                final String done = "OK:" + saveBytes;
                toast("اتحفظ في التنزيلات: " + saveName);
                return done;
            } catch (Exception e) {
                final String msg = "ERR " + e.getMessage();
                toast("الحفظ فشل: " + e.getMessage());
                return msg;
            }
        }
    }

    private void toast(final String text) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Toast.makeText(MainActivity.this, text, Toast.LENGTH_LONG).show();
            }
        });
    }

    private void closeQuietly() {
        try {
            if (saveStream != null) saveStream.close();
        } catch (Exception ignored) {
        }
        saveStream = null;
        if (Build.VERSION.SDK_INT >= 29 && saveUri != null) {
            try {
                getContentResolver().delete(saveUri, null, null);
            } catch (Exception ignored) {
            }
        }
        saveUri = null;
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == PICK_FILE) {
            Uri[] out = null;
            if (res == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int n = data.getClipData().getItemCount();
                    out = new Uri[n];
                    for (int i = 0; i < n; i++) out[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) {
                    out = new Uri[] { data.getData() };
                }
            }
            if (pendingPick != null) {
                pendingPick.onReceiveValue(out);
                pendingPick = null;
            }
            return;
        }
        super.onActivityResult(req, res, data);
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}
